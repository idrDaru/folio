import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchDatasetList, parseDatasetList } from "./dataset-list";
import { GET } from "../app/api/datasets/route";

const record = {
  id: "dataset-1",
  fileName: "report.pdf",
  fileSize: 2 * 1024 * 1024,
  type: "PDF",
  createdAt: "2026-12-14T10:00:00.000Z",
  src: "https://storage.test/report.pdf?signature=example",
};
const result = {
  data: [record],
  meta: {
    total: 21,
    lastPage: 3,
    currentPage: 1,
    perPage: 10,
    prev: null,
    next: 2,
  },
};
async function withFetch(handler: typeof fetch, run: () => Promise<void>) {
  const original = globalThis.fetch;
  const base = process.env.DATASET_API_URL;
  const publicBase = process.env.NEXT_PUBLIC_DATASET_API_URL;
  globalThis.fetch = handler;
  process.env.DATASET_API_URL = "http://server.test/v1/";
  process.env.NEXT_PUBLIC_DATASET_API_URL = "";
  try {
    await run();
  } finally {
    globalThis.fetch = original;
    if (base === undefined) delete process.env.DATASET_API_URL;
    else process.env.DATASET_API_URL = base;
    if (publicBase === undefined)
      delete process.env.NEXT_PUBLIC_DATASET_API_URL;
    else process.env.NEXT_PUBLIC_DATASET_API_URL = publicBase;
  }
}

test("reads paginated records, absent preview links, and empty result pages", () => {
  assert.deepEqual(parseDatasetList(result), result);
  assert.equal(
    parseDatasetList({ ...result, data: [{ ...record, src: undefined }] })
      .data[0].src,
    undefined,
  );
  assert.equal(
    parseDatasetList({
      ...result,
      data: [{ ...record, type: "VIDEO", fileName: "clip.mp4", src: null }],
    }).data[0].type,
    "VIDEO",
  );
  assert.equal(
    parseDatasetList({
      data: [],
      meta: {
        total: 0,
        lastPage: 0,
        currentPage: 1,
        perPage: 10,
        prev: null,
        next: null,
      },
    }).data.length,
    0,
  );
});

test("rejects malformed lists and unsafe preview URLs", () => {
  for (const value of [
    null,
    {},
    { ...result, data: null },
    { ...result, meta: { ...result.meta, total: -1 } },
    { ...result, meta: { ...result.meta, next: "2" } },
    { ...result, data: [record, record] },
    { ...result, data: [{ ...record, src: "javascript:alert(1)" }] },
    { ...result, data: [{ ...record, createdAt: "invalid" }] },
  ])
    assert.throws(() => parseDatasetList(value), /invalid dataset list/);
});

test("preserves server byte sizes, including zero, and rejects invalid sizes", () => {
  assert.equal(parseDatasetList(result).data[0].fileSize, 2 * 1024 * 1024);
  assert.equal(
    parseDatasetList({ ...result, data: [{ ...record, fileSize: 0 }] }).data[0]
      .fileSize,
    0,
  );
  for (const fileSize of [
    undefined,
    null,
    -1,
    1.5,
    "1024",
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(
      () => parseDatasetList({ ...result, data: [{ ...record, fileSize }] }),
      /invalid dataset list/,
    );
  }
});

test("encodes server search, requests a page without caching, and propagates cancellation", async () => {
  const controller = new AbortController();
  await withFetch(
    async (input, init) => {
      const url = new URL(String(input), "http://client.test");
      assert.equal(url.pathname, "/datasets");
      assert.equal(
        new Headers(init?.headers).get("Accept"),
        "application/json",
      );
      assert.equal(url.searchParams.get("page"), "2");
      assert.equal(url.searchParams.get("take"), "10");
      assert.equal(url.searchParams.get("search"), "R&D / 日本語");
      assert.equal(init?.cache, "no-store");
      assert.equal(init?.signal?.aborted, false);
      controller.abort();
      assert.equal(init?.signal?.aborted, true);
      return Response.json(result);
    },
    async () => {
      assert.deepEqual(
        await fetchDatasetList(
          { page: 2, take: 10, search: " R&D / 日本語 " },
          controller.signal,
        ),
        result,
      );
    },
  );
});

test("surfaces list errors and malformed successful responses", async () => {
  await withFetch(
    async () => Response.json({ error: "List unavailable" }, { status: 503 }),
    async () => {
      await assert.rejects(
        fetchDatasetList({ page: 1, take: 10, search: "" }),
        /List unavailable/,
      );
    },
  );
  await withFetch(
    async () => new Response("not json"),
    async () => {
      await assert.rejects(
        fetchDatasetList({ page: 1, take: 10, search: "" }),
        /invalid dataset list/,
      );
    },
  );
});

test("uses the configured dataset base URL and preserves its path prefix", async () => {
  await withFetch(
    async (input) => {
      const url = new URL(String(input));
      assert.equal(
        url.origin + url.pathname,
        "https://datasets.test/service/datasets",
      );
      assert.equal(url.searchParams.get("page"), "1");
      assert.ok(!url.pathname.includes("/api/"));
      return Response.json(result);
    },
    async () => {
      process.env.NEXT_PUBLIC_DATASET_API_URL =
        "https://datasets.test/service/";
      assert.deepEqual(
        await fetchDatasetList({ page: 1, take: 10, search: "" }),
        result,
      );
    },
  );
  await withFetch(
    async () =>
      Response.json(
        {
          message: "Dataset service unavailable",
          error: "Service Unavailable",
        },
        { status: 503 },
      ),
    async () => {
      await assert.rejects(
        fetchDatasetList({ page: 1, take: 10, search: "" }),
        /Dataset service unavailable/,
      );
    },
  );
});

test("GET proxy preserves API prefixes and only forwards supported query parameters", async () => {
  await withFetch(
    async (input, init) => {
      const url = new URL(String(input));
      assert.equal(url.origin + url.pathname, "http://server.test/v1/datasets");
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        page: "2",
        take: "10",
        search: "sales & revenue",
      });
      assert.equal(init?.cache, "no-store");
      return Response.json(result);
    },
    async () => {
      const response = await GET(
        new Request(
          "http://client.test/datasets?page=2&take=10&search=sales%20%26%20revenue&ignored=yes",
        ),
      );
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.deepEqual(await response.json(), result);
    },
  );
});

test("GET proxy validates pagination and missing configuration without contacting the server", async () => {
  await withFetch(
    async () => {
      throw new Error("Unexpected request");
    },
    async () => {
      for (const query of [
        "page=0",
        "page=-1",
        "page=1.5",
        "page=9007199254740992",
        "take=0",
        "take=101",
        "take=abc",
      ])
        assert.equal(
          (await GET(new Request(`http://client.test/datasets?${query}`)))
            .status,
          400,
        );
      delete process.env.DATASET_API_URL;
      assert.equal(
        (await GET(new Request("http://client.test/datasets"))).status,
        503,
      );
    },
  );
});

test("GET proxy preserves server errors and handles invalid responses and network failures", async () => {
  await withFetch(
    async () =>
      Response.json(
        { message: ["First error", "Second error"] },
        { status: 400 },
      ),
    async () => {
      const response = await GET(new Request("http://client.test/datasets"));
      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), {
        error: "First error Second error",
      });
    },
  );
  for (const handler of [
    async () => Response.json({ invalid: true }),
    async () => {
      throw new Error("Offline");
    },
  ]) {
    await withFetch(handler, async () => {
      assert.equal(
        (await GET(new Request("http://client.test/datasets"))).status,
        502,
      );
    });
  }
});
