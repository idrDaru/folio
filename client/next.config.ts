import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_DATASET_API_URL:
      process.env.NEXT_PUBLIC_DATASET_API_URL ??
      process.env.DATASET_API_URL ??
      "",
  },
  rewrites() {
    return {
      beforeFiles: [
        {
          source: "/datasets",
          has: [{ type: "header", key: "accept", value: "application/json" }],
          destination: "/api/datasets",
        },
        {
          source: "/datasets/multipart/:action",
          destination: "/api/datasets/multipart/:action",
        },
        { source: "/chat", destination: "/api/chat" },
        {
          source: "/datasets/:datasetId",
          destination: "/api/datasets/:datasetId",
        },
      ],
    };
  },
  headers() {
    return [
      { source: "/datasets", headers: [{ key: "Vary", value: "Accept" }] },
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
