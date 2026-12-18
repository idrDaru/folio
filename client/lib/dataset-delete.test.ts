import { test } from "node:test";
import assert from "node:assert/strict";
import { deleteDataset } from "./dataset-delete";
import { DELETE } from "../app/api/datasets/[datasetId]/route";

const id = "11111111-1111-4111-8111-111111111111";
async function withFetch(handler: typeof fetch, run: () => Promise<void>) {
  const original = globalThis.fetch;
  const base = process.env.NEXT_PUBLIC_DATASET_API_URL;
  const serverBase = process.env.DATASET_API_URL;
  globalThis.fetch = handler;
  process.env.NEXT_PUBLIC_DATASET_API_URL = "https://datasets.test/service/";
  process.env.DATASET_API_URL = "http://server.test/v1/";
  try {
    await run();
  } finally {
    globalThis.fetch = original;
    if (base === undefined) delete process.env.NEXT_PUBLIC_DATASET_API_URL;
    else process.env.NEXT_PUBLIC_DATASET_API_URL = base;
    if (serverBase === undefined) delete process.env.DATASET_API_URL;
    else process.env.DATASET_API_URL = serverBase;
  }
}

test("deletes at the configured base URL and accepts empty 200/204 responses", async () => {
  for (const status of [200, 204]) {
    await withFetch(
      async (input, init) => {
        assert.equal(
          String(input),
          `https://datasets.test/service/datasets/${id}`,
        );
        assert.equal(init?.method, "DELETE");
        assert.equal(init?.body, undefined);
        assert.equal(init?.signal?.aborted, false);
        return new Response(null, { status });
      },
      async () => {
        await deleteDataset(id);
      },
    );
  }
});

test("supports same-origin deletion without adding an api prefix", async () => {
  await withFetch(
    async (input) => {
      assert.equal(input, `/datasets/${id}`);
      return new Response(null, { status: 204 });
    },
    async () => {
      process.env.NEXT_PUBLIC_DATASET_API_URL = "";
      await deleteDataset(id);
    },
  );
});

test("propagates server and network errors instead of reporting success", async () => {
  for (const payload of [
    { message: "Deletion denied" },
    { message: ["Deletion", "denied"] },
    { error: "Deletion denied" },
  ]) {
    await withFetch(
      async () => Response.json(payload, { status: 500 }),
      async () => {
        await assert.rejects(deleteDataset(id), /Deletion denied/);
      },
    );
  }
  await withFetch(
    async () => new Response("Unavailable", { status: 503 }),
    async () => {
      await assert.rejects(deleteDataset(id), /Couldn’t delete/);
    },
  );
  await withFetch(
    async () => {
      throw new Error("Offline");
    },
    async () => {
      await assert.rejects(deleteDataset(id), /Offline/);
    },
  );
});

test("proxy forwards DELETE to the server prefix and handles empty success", async () => {
  await withFetch(
    async (input, init) => {
      assert.equal(String(input), `http://server.test/v1/datasets/${id}`);
      assert.equal(init?.method, "DELETE");
      assert.equal(init?.cache, "no-store");
      return new Response(null, { status: 200 });
    },
    async () => {
      const response = await DELETE(
        new Request(`http://client.test/datasets/${id}`),
        { params: Promise.resolve({ datasetId: id }) },
      );
      assert.equal(response.status, 204);
      assert.equal(await response.text(), "");
    },
  );
});

test("proxy validates IDs, configuration, and upstream failures", async () => {
  const request = () => new Request(`http://client.test/datasets/${id}`);
  const context = { params: Promise.resolve({ datasetId: id }) };
  await withFetch(
    async () => Response.json({ message: "Deletion failed" }, { status: 500 }),
    async () => {
      assert.equal(
        (
          await DELETE(request(), {
            params: Promise.resolve({ datasetId: "invalid" }),
          })
        ).status,
        400,
      );
      const failed = await DELETE(request(), context);
      assert.equal(failed.status, 500);
      assert.deepEqual(await failed.json(), { error: "Deletion failed" });
      delete process.env.DATASET_API_URL;
      assert.equal((await DELETE(request(), context)).status, 503);
    },
  );
  await withFetch(
    async () => {
      throw new Error("Offline");
    },
    async () => {
      assert.equal((await DELETE(request(), context)).status, 502);
    },
  );
});
