import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

// Docker's first `npm install` copies package.json before the schema exists.
if (!existsSync("prisma/schema.prisma")) {
  process.exit(0);
}

const env = { ...process.env };
if (!env.DATABASE_URL) {
  // `prisma generate` validates env("DATABASE_URL") and does not connect.
  env.DATABASE_URL =
    "postgresql://placeholder:placeholder@127.0.0.1:5432/placeholder?schema=public";
  console.log("DATABASE_URL is unset; generating Prisma Client without connecting.");
}

const result = spawnSync("prisma", ["generate"], {
  stdio: "inherit",
  env,
  shell: process.platform === "win32",
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
