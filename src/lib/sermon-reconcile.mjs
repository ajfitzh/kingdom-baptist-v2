import {
  chooseSermonDate,
  churchCalendarDate,
  isDerivedPartTitle,
  isGenericSermonTitle,
  mergeSyncedSermon,
  parseSermonMetadata,
  youtubeVideoId,
  youtubeWatchUrl,
} from "./youtube-metadata.mjs";

const SHORT_CLIP_SECONDS = 15 * 60;
const MAIN_SERVICE_SECONDS = 20 * 60;

export function reconcileSermons({ sermons, videos, now = new Date(), timeZone = "America/New_York", complete = true }) {
  const rows = sermons.map((sermon) => ({ ...sermon }));
  const log = { hidden: [], unlinked: [], clips: [], retitled: [], merged: [], conflicts: [], unmatched: [] };
  let tempId = -1;
  const prepared = videos.map((video) => prepareVideo(video, now, timeZone));
  const seen = new Set(prepared.map((video) => video.youtubeVideoId));

  // Absence only means "this video is gone" when the listing is the whole channel.
  // RSS and a failed API call return a slice, and a missing id in that slice must
  // not clear a sermon the fetch never saw.
  if (complete) {
    for (const row of rows) {
      if (!isBaserowRow(row) || !row.youtubeVideoId) continue;
      const video = prepared.find((item) => item.youtubeVideoId === row.youtubeVideoId);
      const trustworthy = video && video.status === "aired" && dateKey(row.date) === video.dateKey;
      if (trustworthy) continue;
      log.unlinked.push({
        sermonId: row.id,
        title: row.title,
        youtubeVideoId: row.youtubeVideoId,
        reason: !video ? "missing" : video.status !== "aired" ? video.status : "date-mismatch",
      });
      if (youtubeVideoId(row.videoUrl)) row.videoUrl = null;
      row.youtubeVideoId = null;
      row.syncedVideoUrl = null;
    }
  }

  for (const video of prepared) {
    let row = rows.find((item) => item.youtubeVideoId === video.youtubeVideoId);
    if (!row) {
      row = blankSermon(tempId, video);
      tempId -= 1;
      rows.push(row);
    } else if (!complete && isBaserowRow(row)) {
      continue;
    }

    if (video.status !== "aired") {
      if (!isBaserowRow(row)) {
        const merged = mergeSyncedSermon(row._new ? null : row, video.incoming);
        Object.assign(row, merged.data);
        row.kind = "upcoming";
        row.date = video.displayDate;
        row.source = "youtube";
        row.startedAt = video.startedAt;
        row.durationSeconds = video.durationSeconds;
      }
      log.hidden.push(video.youtubeVideoId);
      continue;
    }

    const merged = mergeSyncedSermon(row._new ? null : row, video.incoming);
    Object.assign(row, merged.data);
    row.kind = video.wasLivestream ? "livestream" : "video";
    row.source = isBaserowRow(row) ? row.source || "baserow" : "youtube";
    row.startedAt = video.startedAt;
    row.durationSeconds = video.durationSeconds;
    row.youtubeVideoId = video.youtubeVideoId;
  }

  const youtubeRows = rows.filter((row) =>
    row.youtubeVideoId &&
    row.kind !== "upcoming" &&
    !isBaserowRow(row) &&
    (complete || seen.has(row.youtubeVideoId))
  );
  for (const group of groupBy(youtubeRows, (row) => dateKey(row.date))) {
    if (group.length < 2) continue;
    const longest = Math.max(...group.map((row) => row.durationSeconds ?? 0));
    if (longest >= MAIN_SERVICE_SECONDS) {
      for (const row of group) {
        if (row.durationSeconds == null || row.durationSeconds === longest) continue;
        if (row.durationSeconds < SHORT_CLIP_SECONDS || row.durationSeconds < longest * 0.4) {
          row.kind = "clip";
          log.clips.push(row.youtubeVideoId);
        }
      }
    }

    const visible = group.filter((row) => row.kind !== "clip").sort(byStart);
    for (const row of visible) {
      const remembered = rememberedTitle(row);
      if (remembered && isDerivedPartTitle(row.syncedTitle)) row.syncedTitle = remembered;
    }
    const auto = visible.filter((row) => isGenericSermonTitle(sourceTitle(row)));
    if (auto.length < 2) {
      for (const row of auto) {
        const source = sourceTitle(row);
        if (isDerivedPartTitle(row.title) && row.title !== source) {
          row.title = source;
          log.retitled.push({ youtubeVideoId: row.youtubeVideoId, title: row.title });
        }
      }
      continue;
    }
    auto.forEach((row, index) => {
      const title = `Sunday Worship (Part ${index + 1})`;
      if (isDerivedPartTitle(row.syncedTitle)) row.syncedTitle = sourceTitle(row);
      if (row.title !== title) log.retitled.push({ youtubeVideoId: row.youtubeVideoId, title });
      row.title = title;
    });
  }

  if (complete) {
    for (const row of rows.filter(isBaserowRow)) {
      if (row.youtubeVideoId && !isPlaceholderUrl(row.videoUrl)) continue;
      const candidates = rows.filter((item) =>
        item.id !== row.id &&
        !isBaserowRow(item) &&
        item.youtubeVideoId &&
        item.kind !== "upcoming" &&
        item.kind !== "clip" &&
        dateKey(item.date) === dateKey(row.date)
      );
      if (candidates.length === 1) {
        const chosen = candidates[0];
        const merged = mergeSyncedSermon(
          { ...row, videoUrl: isPlaceholderUrl(row.videoUrl) ? null : row.videoUrl, syncedVideoUrl: null },
          {
            title: chosen.title,
            speaker: chosen.speaker,
            date: chosen.date,
            scripture: chosen.scripture,
            series: chosen.series,
            description: chosen.description,
            videoUrl: chosen.videoUrl,
            youtubeVideoId: chosen.youtubeVideoId,
            kind: chosen.kind,
          },
        );
        Object.assign(row, merged.data, {
          title: row.title,
          speaker: row.speaker,
          series: row.series,
          scripture: row.scripture,
          date: row.date,
          youtubeVideoId: chosen.youtubeVideoId,
          videoUrl: chosen.videoUrl || youtubeWatchUrl(chosen.youtubeVideoId),
          kind: chosen.kind === "livestream" ? "livestream" : "video",
          source: "baserow",
          baserowId: row.baserowId,
          syncedTitle: chosen.syncedTitle || chosen.title,
        });
        log.merged.push({ title: row.title, date: dateKey(row.date), youtubeVideoId: chosen.youtubeVideoId });
        const index = rows.findIndex((item) => item.id === chosen.id);
        if (index >= 0) rows.splice(index, 1);
      } else if (candidates.length > 1) {
        log.conflicts.push({
          title: row.title,
          date: dateKey(row.date),
          videos: candidates.map((item) => item.youtubeVideoId),
        });
      } else {
        log.unmatched.push({ title: row.title, date: dateKey(row.date) });
      }
    }
  }

  return { sermons: rows, log };
}

export function broadcastStatus(video, now = new Date()) {
  const broadcast = video.liveBroadcastContent || "none";
  const actual = parseTime(video.actualStartTime);
  const scheduled = parseTime(video.scheduledStartTime);
  const aired = actual && actual.getTime() <= now.getTime();
  if (aired) return "aired";
  if (scheduled && scheduled.getTime() > now.getTime()) return "upcoming";
  if (broadcast === "upcoming" || broadcast === "live") {
    return scheduled ? "upcoming" : "unscheduled";
  }
  return "aired";
}

export function dateKey(value, timeZone = "America/New_York") {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (date.toISOString().endsWith("T12:00:00.000Z")) return date.toISOString().slice(0, 10);
  const church = churchCalendarDate(date, timeZone);
  return church ? church.toISOString().slice(0, 10) : null;
}

export function isPlaceholderUrl(url) {
  if (!url) return true;
  if (/example\.com/i.test(url)) return true;
  return youtubeVideoId(url) == null;
}

export function isAutoSermonTitle(title) {
  return /^sunday worship(?: \(part \d+\))?$/i.test(String(title || "").trim());
}

export function parseIsoDuration(value) {
  if (!value) return null;
  const match = String(value).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return null;
  return (Number(match[1] || 0) * 3600) + (Number(match[2] || 0) * 60) + Number(match[3] || 0);
}

function prepareVideo(video, now, timeZone) {
  const status = broadcastStatus(video, now);
  const startedAt = video.actualStartTime || video.publishedAt || null;
  const airedDate = churchCalendarDate(video.actualStartTime || video.publishedAt, timeZone);
  const scheduledDate = video.scheduledStartTime ? churchCalendarDate(video.scheduledStartTime, timeZone) : null;
  const displayDate = status === "aired" ? airedDate : (scheduledDate || airedDate);
  const parsed = parseSermonMetadata({
    title: video.title,
    description: video.description,
    actualStartTime: status === "aired" ? video.actualStartTime : null,
    publishedAt: status === "aired" ? video.publishedAt : (video.scheduledStartTime || video.publishedAt),
    timeZone,
  });
  if (status === "aired") {
    const chosen = chooseSermonDate({
      title: video.title,
      description: video.description,
      actualStartTime: video.actualStartTime,
      publishedAt: video.publishedAt,
      timeZone,
    });
    if (chosen) parsed.date = chosen;
  } else if (displayDate) {
    parsed.date = displayDate;
  }
  const wasLivestream = Boolean(
    video.actualStartTime ||
    video.scheduledStartTime ||
    video.liveBroadcastContent === "live" ||
    video.liveBroadcastContent === "upcoming"
  );
  return {
    ...video,
    status,
    dateKey: displayDate ? displayDate.toISOString().slice(0, 10) : null,
    displayDate,
    startedAt,
    wasLivestream,
    durationSeconds: video.durationSeconds ?? null,
    videoUrl: video.videoUrl || youtubeWatchUrl(video.youtubeVideoId),
    incoming: {
      ...parsed,
      videoUrl: video.videoUrl || youtubeWatchUrl(video.youtubeVideoId),
      youtubeVideoId: video.youtubeVideoId,
      kind: wasLivestream ? "livestream" : "video",
    },
  };
}

function blankSermon(id, video) {
  return {
    id,
    _new: true,
    title: "",
    speaker: "",
    date: video.displayDate,
    scripture: null,
    series: null,
    description: "",
    videoUrl: null,
    youtubeVideoId: null,
    kind: "video",
    baserowId: null,
    source: "youtube",
    syncedTitle: null,
    syncedSpeaker: null,
    syncedDate: null,
    syncedScripture: null,
    syncedSeries: null,
    syncedDescription: null,
    syncedVideoUrl: null,
  };
}

function isBaserowRow(row) {
  return row.baserowId != null || row.source === "baserow";
}

function sourceTitle(row) {
  return rememberedTitle(row) || "Sunday Worship";
}

function rememberedTitle(row) {
  if (row.syncedTitle && !isDerivedPartTitle(row.syncedTitle)) return row.syncedTitle;
  if (row.title && !isDerivedPartTitle(row.title)) return row.title;
  return null;
}

function groupBy(items, keyFn) {
  const groups = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()];
}

function byStart(left, right) {
  const a = left.startedAt ? new Date(left.startedAt).getTime() : 0;
  const b = right.startedAt ? new Date(right.startedAt).getTime() : 0;
  if (a !== b) return a - b;
  return String(left.youtubeVideoId).localeCompare(String(right.youtubeVideoId));
}

function parseTime(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
