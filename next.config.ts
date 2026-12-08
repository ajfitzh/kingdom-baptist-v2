import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Keep Prisma's query engine external so a later DATABASE_URL works on Vercel.
  serverExternalPackages: ["@prisma/client", "prisma"],
};

export default nextConfig;
