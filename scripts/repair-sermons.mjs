import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { fetchChannelVideos } from "../src/lib/youtube-fetch.mjs";
import { backupRowToSermon, parseCsv, planSermonRepair } from "../src/lib/sermon-repair.mjs";

const csvPath = process.argv[2];
if (!csvPath) {
  console.error("Usage: npm run repair:sermons -- <backup.csv>");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const backup = parseCsv(readFileSync(csvPath, "utf8")).map(backupRowToSermon);
const prisma = new PrismaClient();

try {
  const current = await prisma.sermon.findMany();
  let videos = [];
  if (process.env.YOUTUBE_API_KEY) {
    const fetched = await fetchChannelVideos({ apiKey: process.env.YOUTUBE_API_KEY });
    videos = fetched.videos;
  } else {
    console.log("YOUTUBE_API_KEY is not set. Dates will use the backup text and saved livestream date, not a fresh live start time.");
  }

  const { changes } = planSermonRepair({ current, backup, videos });
  if (changes.length === 0) {
    console.log("No sermon rows need repair.");
  } else {
    for (const change of changes) {
      const data = {};
      for (const [field, value] of Object.entries(change.fields)) {
        console.log(`${field} ${change.id} ${change.youtubeVideoId}: "${value.from}" -> "${value.to}"`);
        data[field] = field === "date" || field === "syncedDate" ? new Date(`${value.to}T12:00:00.000Z`) : value.to;
      }
      await prisma.sermon.update({ where: { id: change.id }, data });
    }
    console.log(`Repair finished. ${changes.length} sermon${changes.length === 1 ? "" : "s"} changed.`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
