import { fetchChannelVideos, DEFAULT_CHANNEL_ID } from "./youtube-fetch.mjs";
import { mergeSyncedSermon, parseSermonMetadata, youtubeWatchUrl } from "./youtube-metadata.mjs";

export async function syncYoutubeSermons(prisma, options = {}) {
  const channelId = options.channelId || process.env.YOUTUBE_CHANNEL_ID || DEFAULT_CHANNEL_ID;
  const apiKey = options.apiKey ?? process.env.YOUTUBE_API_KEY ?? "";
  const timeZone = options.timeZone || process.env.CHURCH_TIMEZONE || "America/New_York";
  const fetched = await fetchChannelVideos({ apiKey, channelId });

  let created = 0;
  let updated = 0;
  let unchanged = 0;

  for (const video of fetched.videos) {
    const incoming = incomingSermon(video, timeZone);
    if (!incoming.date || !incoming.youtubeVideoId) {
      unchanged += 1;
      continue;
    }
    const existing = await prisma.sermon.findUnique({
      where: { youtubeVideoId: video.youtubeVideoId },
    });

    if (!existing) {
      const merged = mergeSyncedSermon(null, incoming);
      await prisma.sermon.create({
        data: {
          ...merged.data,
          source: "youtube",
        },
      });
      created += 1;
      continue;
    }

    const merged = mergeSyncedSermon(existing, incoming);
    if (!merged.changed) {
      unchanged += 1;
      continue;
    }

    await prisma.sermon.update({
      where: { id: existing.id },
      data: {
        ...merged.data,
        source: existing.source || "youtube",
      },
    });
    updated += 1;
  }

  return {
    mode: fetched.mode,
    partial: fetched.partial,
    notice: fetched.notice,
    channelId,
    fetched: fetched.videos.length,
    created,
    updated,
    unchanged,
  };
}

function incomingSermon(video, timeZone) {
  const parsed = parseSermonMetadata({
    title: video.title,
    description: video.description,
    publishedAt: video.publishedAt,
    timeZone,
  });
  return {
    ...parsed,
    videoUrl: video.videoUrl || youtubeWatchUrl(video.youtubeVideoId),
    youtubeVideoId: video.youtubeVideoId,
    kind: video.kind || "video",
  };
}
