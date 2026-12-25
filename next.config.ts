import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: import.meta.dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  headers: async () => [
    {
      // The files only change when the model does, and re-downloading 9 MB would slow every rejoin.
      source: "/model/:file*",
      headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
    },
  ],
};

export default nextConfig;
