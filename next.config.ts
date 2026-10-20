import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native module (reads the .parquet files on the server, see src/lib/parquet.ts)
  serverExternalPackages: ["@duckdb/node-api"],
};

export default nextConfig;
