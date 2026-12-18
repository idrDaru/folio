import { test } from "node:test";
import assert from "node:assert/strict";
import { uploadDataset, type UploadProgress } from "./multipart-upload";

const datasetId = "11111111-1111-4111-8111-111111111111";
const datasetBase = "https://datasets.test/service";
const pdf = () =>
  new File(["%PDF-1.7\nexample"], "report.pdf", { type: "application/pdf" });
const json = (body: unknown, status = 200) => Response.json(body, { status });
const done = () => new Response(null, { status: 204 });
const session = (urls = ["https://storage.test/part-1"]) =>
  json({ datasetId, presignedUrls: urls });

async function withFetch(handler: typeof fetch, run: () => Promise<void>) {
  const original = globalThis.fetch;
  const originalBase = process.env.NEXT_PUBLIC_DATASET_API_URL;
  globalThis.fetch = handler;
  process.env.NEXT_PUBLIC_DATASET_API_URL = `${datasetBase}/`;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
    if (originalBase === undefined)
      delete process.env.NEXT_PUBLIC_DATASET_API_URL;
    else process.env.NEXT_PUBLIC_DATASET_API_URL = originalBase;
  }
}

test("uploads exact 10 MiB parts and completes with ordered, unmodified ETags", async () => {
  const file = new File(
    ["%PDF-", new Uint8Array(11 * 1024 * 1024)],
    "report.pdf",
    { type: "application/pdf" },
  );
  const chunks: Blob[] = [];
  const stages: UploadProgress[] = [];
  const calls: string[] = [];
  await withFetch(
    async (input, init) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("presigned-urls")) {
        assert.deepEqual(JSON.parse(String(init?.body)), {
          fileName: file.name,
          fileSize: file.size,
          fileMimeType: "application/pdf",
        });
        return session([
          "https://storage.test/part-1",
          "https://storage.test/part-2",
        ]);
      }
      if (init?.method === "PUT") {
        assert.equal(init.credentials, "omit");
        assert.equal(init.headers, undefined);
        assert.ok(init.body instanceof Blob);
        chunks.push(init.body);
        return new Response(null, {
          headers: { ETag: `"etag-${chunks.length}"` },
        });
      }
      assert.ok(url.endsWith("complete"));
      assert.deepEqual(JSON.parse(String(init?.body)), {
        datasetId,
        parts: [
          { partNumber: 1, etag: '"etag-1"' },
          { partNumber: 2, etag: '"etag-2"' },
        ],
      });
      return done();
    },
    async () => {
      assert.equal(
        await uploadDataset(file, {
          onProgress: (value) => stages.push(value),
        }),
        datasetId,
      );
    },
  );
  assert.deepEqual(
    chunks.map((chunk) => chunk.size),
    [10 * 1024 * 1024, 1024 * 1024 + 5],
  );
  assert.deepEqual(
    Buffer.concat(
      await Promise.all(
        chunks.map(async (chunk) => Buffer.from(await chunk.arrayBuffer())),
      ),
    ),
    Buffer.from(await file.arrayBuffer()),
  );
  assert.deepEqual(calls, [
    `${datasetBase}/datasets/multipart/presigned-urls`,
    "https://storage.test/part-1",
    "https://storage.test/part-2",
    `${datasetBase}/datasets/multipart/complete`,
  ]);
  assert.equal(stages[0].stage, "preparing");
  assert.equal(stages.at(-1)?.stage, "completing");
  assert.equal(stages.at(-1)?.uploadedBytes, file.size);
});

test("normalizes video MIME types when browsers omit them", async () => {
  const file = new File(
    [new Uint8Array([0, 0, 0, 12]), "ftypisom"],
    "clip.MP4",
  );
  await withFetch(
    async (input, init) => {
      if (String(input).endsWith("presigned-urls")) {
        assert.equal(JSON.parse(String(init?.body)).fileMimeType, "video/mp4");
        return session();
      }
      if (init?.method === "PUT")
        return new Response(null, { headers: { ETag: '"video"' } });
      return done();
    },
    async () => {
      assert.equal(await uploadDataset(file), datasetId);
    },
  );
});

for (const failure of [
  "part failure",
  "missing ETag",
  "completion failure",
  "network failure",
  "wrong part count",
]) {
  test(`aborts the server session after ${failure}`, async () => {
    const calls: string[] = [];
    await withFetch(
      async (input, init) => {
        const url = String(input);
        calls.push(url);
        if (url.endsWith("presigned-urls"))
          return failure === "wrong part count" ? session([]) : session();
        if (url.endsWith("abort")) {
          assert.deepEqual(JSON.parse(String(init?.body)), { datasetId });
          return done();
        }
        if (init?.method === "PUT") {
          if (failure === "network failure")
            throw new TypeError("Network failure");
          return new Response(null, {
            status: failure === "part failure" ? 500 : 200,
            headers: failure === "missing ETag" ? {} : { ETag: '"part"' },
          });
        }
        return json({ error: "Completion failed" }, 500);
      },
      async () => {
        await assert.rejects(uploadDataset(pdf()));
      },
    );
    assert.equal(calls.at(-1), `${datasetBase}/datasets/multipart/abort`);
    if (failure !== "completion failure")
      assert.ok(!calls.some((call) => call.endsWith("complete")));
  });
}

test("cancellation after initiation still aborts with an independent signal", async () => {
  const controller = new AbortController();
  let aborted = false;
  await withFetch(
    async (input, init) => {
      if (String(input).endsWith("presigned-urls")) {
        controller.abort();
        return session();
      }
      assert.ok(String(input).endsWith("abort"));
      assert.equal(init?.signal?.aborted, false);
      aborted = true;
      return done();
    },
    async () => {
      await assert.rejects(
        uploadDataset(pdf(), { signal: controller.signal }),
        /Upload canceled/,
      );
    },
  );
  assert.ok(aborted);
});

test("cancellation during PUT aborts the upload without completing", async () => {
  const controller = new AbortController();
  let aborted = false;
  await withFetch(
    async (input, init) => {
      if (String(input).endsWith("presigned-urls")) return session();
      if (String(input).endsWith("abort")) {
        aborted = true;
        return done();
      }
      assert.equal(init?.method, "PUT");
      controller.abort();
      init.signal?.throwIfAborted();
      throw new Error("Expected abort");
    },
    async () => {
      await assert.rejects(
        uploadDataset(pdf(), { signal: controller.signal }),
        /Upload canceled/,
      );
    },
  );
  assert.ok(aborted);
});

test("reports cleanup failures instead of claiming a failed upload was removed", async () => {
  await withFetch(
    async (input, init) => {
      if (String(input).endsWith("presigned-urls")) return session();
      if (init?.method === "PUT") return new Response(null, { status: 500 });
      return json({ error: "Abort failed" }, 500);
    },
    async () => {
      await assert.rejects(
        uploadDataset(pdf()),
        /Server cleanup could not be confirmed/,
      );
    },
  );
});

test("rejects invalid files and pre-canceled uploads without creating server sessions", async () => {
  await withFetch(
    async () => {
      throw new Error("Unexpected network request");
    },
    async () => {
      await assert.rejects(
        uploadDataset(new File(["invalid"], "clip.mp4", { type: "video/mp4" })),
        /valid MP4/,
      );
      await assert.rejects(
        uploadDataset(pdf(), { signal: AbortSignal.abort() }),
        { name: "AbortError" },
      );
    },
  );
});

test("does not try to abort when initiation fails before returning a dataset ID", async () => {
  let calls = 0;
  await withFetch(
    async () => {
      calls++;
      return json({ error: "Server unavailable" }, 503);
    },
    async () => {
      await assert.rejects(uploadDataset(pdf()), /Server unavailable/);
    },
  );
  assert.equal(calls, 1);
});

test("shows Nest validation messages from the configured upload server", async () => {
  await withFetch(
    async (input) => {
      assert.equal(
        String(input),
        `${datasetBase}/datasets/multipart/presigned-urls`,
      );
      return json(
        {
          message: ["File is too large", "Unsupported file type"],
          error: "Bad Request",
        },
        400,
      );
    },
    async () => {
      await assert.rejects(
        uploadDataset(pdf()),
        /File is too large Unsupported file type/,
      );
    },
  );
});
