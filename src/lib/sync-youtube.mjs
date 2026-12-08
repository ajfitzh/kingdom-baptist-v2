import { fetchChannelVideos, DEFAULT_CHANNEL_ID } from "./youtube-fetch.mjs";
import { reconcileSermons } from "./sermon-reconcile.mjs";

const PERSISTED_FIELDS = [
  "title",
  "date",
  "speaker",
  "videoUrl",
  "youtubeVideoId",
  "description",
  "scripture",
  "series",
  "kind",
  "baserowId",
  "source",
  "syncedTitle",
  "syncedSpeaker",
  "syncedDate",
  "syncedScripture",
  "syncedSeries",
  "syncedDescription",
  "syncedVideoUrl",
];

export async function syncYoutubeSermons(prisma, options = {}) {
  const channelId = options.channelId || process.env.YOUTUBE_CHANNEL_ID || DEFAULT_CHANNEL_ID;
  const apiKey = options.apiKey ?? process.env.YOUTUBE_API_KEY ?? "";
  const timeZone = options.timeZone || process.env.CHURCH_TIMEZONE || "America/New_York";
  const fetched = await fetchChannelVideos({ apiKey, channelId, onApiError: "rss" });
  const before = await prisma.sermon.findMany();
  const complete = fetched.mode === "api" && fetched.partial !== true;
  const { sermons, log } = reconcileSermons({
    sermons: before,
    videos: fetched.videos,
    now: options.now,
    timeZone,
    complete,
  });

  await applyReconcile(prisma, before, sermons);

  for (const conflict of log.conflicts) {
    console.log(`No single YouTube sermon for "${conflict.title}" on ${conflict.date}: ${conflict.videos.join(", ")}`);
  }

  return {
    mode: fetched.mode,
    partial: fetched.partial,
    notice: partialSyncNotice({ mode: fetched.mode, partial: fetched.partial, notice: fetched.notice }),
    channelId,
    fetched: fetched.videos.length,
    hidden: log.hidden,
    unlinked: log.unlinked,
    clips: log.clips,
    retitled: log.retitled,
    merged: log.merged,
    conflicts: log.conflicts,
    unmatched: log.unmatched,
  };
}

async function applyReconcile(prisma, before, after) {
  const beforeById = new Map(before.map((row) => [row.id, row]));
  const keptIds = new Set(after.filter((row) => row.id > 0).map((row) => row.id));

  for (const row of before) {
    if (!keptIds.has(row.id)) {
      await prisma.sermon.delete({ where: { id: row.id } });
    }
  }

  for (const row of after) {
    if (row.id > 0 && !sameSermon(beforeById.get(row.id), row)) {
      await prisma.sermon.update({ where: { id: row.id }, data: sermonData(row) });
    }
  }

  for (const row of after) {
    if (row.id < 0) {
      await prisma.sermon.create({ data: sermonData(row) });
    }
  }
}

function sermonData(row) {
  return {
    title: row.title || "Sunday Worship",
    date: row.date,
    speaker: row.speaker || "",
    videoUrl: row.videoUrl || null,
    youtubeVideoId: row.youtubeVideoId || null,
    description: row.description || "",
    scripture: row.scripture || null,
    series: row.series || null,
    kind: row.kind || "video",
    baserowId: row.baserowId ?? null,
    source: row.source || "youtube",
    syncedTitle: row.syncedTitle ?? null,
    syncedSpeaker: row.syncedSpeaker ?? null,
    syncedDate: row.syncedDate ?? null,
    syncedScripture: row.syncedScripture ?? null,
    syncedSeries: row.syncedSeries ?? null,
    syncedDescription: row.syncedDescription ?? null,
    syncedVideoUrl: row.syncedVideoUrl ?? null,
    lastSyncedAt: row.lastSyncedAt ?? new Date(),
  };
}

function sameSermon(before, after) {
  if (!before) return false;
  return PERSISTED_FIELDS.every((field) => sameValue(before[field], after[field]));
}

export function partialSyncNotice(result) {
  if (!result || (result.mode !== "rss" && result.partial !== true)) return null;
  return result.notice || "YouTube sync read a partial video list. Sermons missing from that list were left unchanged.";
}

function sameValue(left, right) {
  const a = left instanceof Date ? left.getTime() : left ?? null;
  const b = right instanceof Date ? right.getTime() : right ?? null;
  if (a instanceof Date || b instanceof Date) return false;
  return a === b || (Number.isFinite(a) && Number.isFinite(b) && a === b);
}
