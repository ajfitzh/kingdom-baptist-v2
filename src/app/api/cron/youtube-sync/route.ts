import { timingSafeEqual } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { partialSyncNotice, syncYoutubeSermons } from "@/lib/sync-youtube.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return Response.json({
      ok: true,
      skipped: true,
      reason: "DATABASE_URL is not set. The site is still serving Baserow, or an empty sermon list when Baserow is not configured.",
    });
  }

  const prisma = new PrismaClient();
  try {
    const result = await syncYoutubeSermons(prisma);
    const notice = partialSyncNotice(result);
    if (notice) console.log(notice);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "YouTube sync failed";
    console.error(`YouTube sync failed: ${message}`);
    return Response.json({ ok: false, error: message }, { status: 500 });
  } finally {
    await prisma.$disconnect();
  }
}

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET || "";
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  const left = Buffer.from(token);
  const right = Buffer.from(secret);
  if (!secret || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
