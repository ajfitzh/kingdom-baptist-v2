import { PrismaClient } from "@prisma/client";
import { syncYoutubeSermons } from "../src/lib/sync-youtube.mjs";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Create the Postgres database first, then run this backfill against its direct connection string.");
  process.exit(1);
}

if (!process.env.YOUTUBE_API_KEY) {
  console.log("YOUTUBE_API_KEY is not set. Sync will use the public RSS feed, which only contains the latest 15 videos.");
}

const prisma = new PrismaClient();

try {
  const result = await syncYoutubeSermons(prisma);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
