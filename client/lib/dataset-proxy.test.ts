import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/datasets/multipart/[action]/route";

const datasetId = "11111111-1111-4111-8111-111111111111";
const metadata = {
  fileName: "report.pdf",
  fileSize: 42,
  fileMimeType: "application/pdf",
};
const context = (action: string) => ({ params: Promise.resolve({ action }) });
const request = (body: unknown) =>
  new Request("http://client.test/datasets/multipart/test", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });

test("proxies the Nest contract and preserves a configured API prefix", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.DATASET_API_URL;
  process.env.DATASET_API_URL = "http://server.test/v1";
  const calls: string[] = [];
  globalThis.fetch = async (input, init) => {
    calls.push(String(input));
    assert.equal(init?.method, "POST");
    assert.equal(init?.cache, "no-store");
    if (String(input).endsWith("presigned-urls")) {
      assert.deepEqual(JSON.parse(String(init?.body)), metadata);
      return Response.json({
        datasetId,
        presignedUrls: ["https://storage.test/part"],
      });
    }
    return new Response(null, { status: 201 });
  };
  try {
    const response = await POST(request(metadata), context("presigned-urls"));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      datasetId,
      presignedUrls: ["https://storage.test/part"],
    });
    for (const action of ["complete", "abort"]) {
      const result = await POST(
        request({ datasetId, parts: [{ partNumber: 1, etag: '"etag"' }] }),
        context(action),
      );
      assert.equal(result.status, 204);
      assert.equal(await result.text(), "");
    }
    assert.deepEqual(calls, [
      "http://server.test/v1/datasets/multipart/presigned-urls",
      "http://server.test/v1/datasets/multipart/complete",
      "http://server.test/v1/datasets/multipart/abort",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.DATASET_API_URL;
    else process.env.DATASET_API_URL = originalUrl;
  }
});

test("rejects unknown operations and malformed payloads before contacting Nest", async () => {
  assert.equal((await POST(request(metadata), context("unknown"))).status, 404);
  for (const [action, body] of [
    ["presigned-urls", { fileName: "report.exe", fileSize: 42 }],
    ["presigned-urls", { ...metadata, fileMimeType: "video/mp4" }],
    ["presigned-urls", { ...metadata, fileSize: 0 }],
    ["presigned-urls", { ...metadata, fileSize: 20 * 1024 * 1024 + 1 }],
    ["abort", { datasetId: "invalid" }],
    ["complete", { datasetId, parts: [] }],
    ["complete", { datasetId, parts: [{ partNumber: 2, etag: "x" }] }],
    ["complete", { datasetId, parts: [{ partNumber: 1, etag: "" }] }],
  ] as const)
    assert.equal((await POST(request(body), context(action))).status, 400);
});

test("surfaces missing configuration, Nest validation messages, and connectivity failures", async () => {
  const originalUrl = process.env.DATASET_API_URL;
  const originalFetch = globalThis.fetch;
  try {
    delete process.env.DATASET_API_URL;
    assert.equal(
      (await POST(request(metadata), context("presigned-urls"))).status,
      503,
    );
    process.env.DATASET_API_URL = "http://server.test";
    globalThis.fetch = async () =>
      Response.json(
        { message: ["First error", "Second error"] },
        { status: 400 },
      );
    const invalid = await POST(request(metadata), context("presigned-urls"));
    assert.equal(invalid.status, 400);
    assert.deepEqual(await invalid.json(), {
      error: "First error Second error",
    });
    globalThis.fetch = async () => {
      throw new Error("Offline");
    };
    assert.equal(
      (await POST(request(metadata), context("presigned-urls"))).status,
      502,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.DATASET_API_URL;
    else process.env.DATASET_API_URL = originalUrl;
  }
});
