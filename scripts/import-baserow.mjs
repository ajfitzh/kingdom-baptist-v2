import { PrismaClient } from "@prisma/client";
import { preferImportedValue, youtubeVideoId, youtubeWatchUrl } from "../src/lib/youtube-metadata.mjs";

const missing = ["DATABASE_URL", "BASEROW_TOKEN", "BASEROW_SERMONS_TABLE_ID", "BASEROW_EVENTS_TABLE_ID"]
  .filter((name) => !process.env[name]);

if (missing.length > 0) {
  console.error(`Missing ${missing.join(", ")}.`);
  console.error("This import reads the existing Baserow tables once and writes them to Postgres. It does not run during the Vercel build.");
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const sermons = await importTable(process.env.BASEROW_SERMONS_TABLE_ID, importSermon);
  const events = await importTable(process.env.BASEROW_EVENTS_TABLE_ID, importEvent);
  console.log(`Baserow import finished. Sermons created ${sermons.created}, updated ${sermons.updated}, skipped ${sermons.skipped}. Events created ${events.created}, updated ${events.updated}, skipped ${events.skipped}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

async function importTable(tableId, save) {
  let url = `https://api.baserow.io/api/database/rows/table/${encodeURIComponent(tableId)}/?user_field_names=true&size=200`;
  const totals = { created: 0, updated: 0, skipped: 0 };

  while (url) {
    const response = await fetch(url, {
      headers: { Authorization: `Token ${process.env.BASEROW_TOKEN}` },
    });
    if (!response.ok) {
      throw new Error(`Baserow returned ${response.status} while reading table ${tableId}.`);
    }
    const page = await response.json();
    for (const row of page.results || []) {
      const result = await save(row);
      totals[result] += 1;
    }
    url = page.next || "";
  }

  return totals;
}

async function importSermon(row) {
  const title = text(row, ["Title", "title", "Name"]);
  const date = parseDate(value(row, ["Date", "date"]));
  if (!title || !date) return "skipped";

  const videoValue = text(row, ["Video_URL", "Video URL", "YouTube URL", "Youtube URL", "YouTube", "Link"]);
  const youtubeId = youtubeVideoId(videoValue);
  const speaker = speakerName(value(row, ["Speaker", "speaker"]));
  const description = text(row, ["Description", "description", "Notes"]);
  const scripture = text(row, ["Scripture", "scripture", "Passage"]);
  const series = text(row, ["Series", "series"]);
  const imported = {
    title,
    date,
    speaker,
    description,
    scripture: scripture || null,
    series: series || null,
    videoUrl: youtubeId ? youtubeWatchUrl(youtubeId) : videoValue || null,
    youtubeVideoId: youtubeId,
  };

  const existing = await findSermon(row.id, youtubeId);
  if (!existing) {
    await prisma.sermon.create({
      data: {
        ...imported,
        speaker: imported.speaker || "",
        description: imported.description || "",
        baserowId: row.id,
        source: "baserow",
        kind: "video",
      },
    });
    return "created";
  }

  await prisma.sermon.update({
    where: { id: existing.id },
    data: {
      baserowId: existing.baserowId ?? row.id,
      title: preferImportedValue(existing.title, existing.syncedTitle, imported.title),
      speaker: preferImportedValue(existing.speaker, existing.syncedSpeaker, imported.speaker),
      date: preferImportedValue(existing.date, existing.syncedDate, imported.date, { date: true }),
      description: preferImportedValue(existing.description, existing.syncedDescription, imported.description),
      scripture: preferImportedValue(existing.scripture, existing.syncedScripture, imported.scripture),
      series: preferImportedValue(existing.series, existing.syncedSeries, imported.series),
      videoUrl: preferImportedValue(existing.videoUrl, existing.syncedVideoUrl, imported.videoUrl),
      youtubeVideoId: existing.youtubeVideoId || imported.youtubeVideoId,
      syncedTitle: clearedIfReplaced(existing.title, existing.syncedTitle, imported.title, existing.syncedTitle),
      syncedSpeaker: clearedIfReplaced(existing.speaker, existing.syncedSpeaker, imported.speaker, existing.syncedSpeaker),
      syncedDate: clearedIfReplaced(existing.date, existing.syncedDate, imported.date, existing.syncedDate, true),
      syncedDescription: clearedIfReplaced(existing.description, existing.syncedDescription, imported.description, existing.syncedDescription),
      syncedScripture: clearedIfReplaced(existing.scripture, existing.syncedScripture, imported.scripture, existing.syncedScripture),
      syncedSeries: clearedIfReplaced(existing.series, existing.syncedSeries, imported.series, existing.syncedSeries),
      syncedVideoUrl: clearedIfReplaced(existing.videoUrl, existing.syncedVideoUrl, imported.videoUrl, existing.syncedVideoUrl),
    },
  });
  return "updated";
}

async function importEvent(row) {
  const eventName = text(row, ["Event Name", "Event_Name", "Name", "Title"]);
  const date = parseDate(value(row, ["Date", "date"]));
  if (!eventName || !date) return "skipped";

  const description = text(row, ["Description", "description"]) || "";
  const signupLink = text(row, ["Signup Link", "Signup_Link", "Sign Up Link", "Link"]) || null;
  const existing = await prisma.churchEvent.findUnique({ where: { baserowId: row.id } });

  if (!existing) {
    await prisma.churchEvent.create({
      data: { eventName, date, description, signupLink, baserowId: row.id, source: "baserow" },
    });
    return "created";
  }

  await prisma.churchEvent.update({
    where: { id: existing.id },
    data: { eventName, date, description, signupLink },
  });
  return "updated";
}

async function findSermon(baserowId, youtubeId) {
  const byBaserow = await prisma.sermon.findUnique({ where: { baserowId } });
  if (byBaserow) return byBaserow;
  if (!youtubeId) return null;
  return prisma.sermon.findUnique({ where: { youtubeVideoId: youtubeId } });
}

function clearedIfReplaced(current, synced, imported, previousSynced, date = false) {
  const next = preferImportedValue(current, synced, imported, { date });
  const replaced = String(next ?? "") !== String(current ?? "") || (date && next instanceof Date && current instanceof Date && next.getTime() !== current.getTime());
  return replaced ? null : previousSynced;
}

function value(row, names) {
  for (const name of names) {
    if (row[name] != null && row[name] !== "") return row[name];
  }
  return undefined;
}

function text(row, names) {
  const found = value(row, names);
  if (typeof found === "string") return found.trim();
  if (found && typeof found === "object" && typeof found.value === "string") return found.value.trim();
  if (found && typeof found === "object" && typeof found.url === "string") return found.url.trim();
  return "";
}

function speakerName(found) {
  if (typeof found === "string") return found.trim();
  if (found && typeof found === "object" && typeof found.value === "string") return found.value.trim();
  return "";
}

function parseDate(input) {
  if (!input) return null;
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [year, month, day] = input.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  }
  const date = new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}
