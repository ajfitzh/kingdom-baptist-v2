import { chooseSermonDate, isDerivedPartTitle, parseSermonMetadata } from "./youtube-metadata.mjs";
import { dateKey } from "./sermon-reconcile.mjs";

export function planSermonRepair({ current, backup, videos = [], timeZone = "America/New_York" }) {
  const videosById = new Map(videos.filter((video) => video.youtubeVideoId).map((video) => [video.youtubeVideoId, video]));
  const backupByBaserow = new Map();
  const backupByYoutube = new Map();
  for (const row of backup) {
    if (row.baserowId != null && row.baserowId !== "") backupByBaserow.set(String(row.baserowId), row);
    if (row.youtubeVideoId) backupByYoutube.set(row.youtubeVideoId, row);
  }

  const changes = [];
  for (const row of current) {
    const source = backupFor(row, backupByBaserow, backupByYoutube);
    const fields = {};
    let titleForDate = row.title;
    let descriptionForDate = source?.description ?? row.description ?? "";

    if (source && titleDamaged(row)) {
      const restoredTitle = source.title;
      const restoredSynced = isDerivedPartTitle(source.syncedTitle) ? source.title : (source.syncedTitle || source.title);
      if (row.title !== restoredTitle) fields.title = { from: row.title, to: restoredTitle };
      if ((row.syncedTitle || "") !== (restoredSynced || "")) {
        fields.syncedTitle = { from: row.syncedTitle || "", to: restoredSynced || "" };
      }
      titleForDate = restoredTitle;
      descriptionForDate = source.description || "";
    } else if (!source && titleDamaged(row) && videosById.has(row.youtubeVideoId)) {
      const video = videosById.get(row.youtubeVideoId);
      const parsed = parseSermonMetadata({
        title: video.title,
        description: video.description,
        actualStartTime: video.actualStartTime,
        publishedAt: video.publishedAt,
        timeZone,
      });
      if (row.title !== parsed.title) fields.title = { from: row.title, to: parsed.title };
      if ((row.syncedTitle || "") !== parsed.title) fields.syncedTitle = { from: row.syncedTitle || "", to: parsed.title };
      titleForDate = parsed.title;
      descriptionForDate = video.description || "";
    }

    if (row.kind !== "upcoming" && row.baserowId == null) {
      const video = videosById.get(row.youtubeVideoId);
      const chosen = chooseSermonDate({
        title: titleForDate,
        description: descriptionForDate,
        actualStartTime: video?.actualStartTime || null,
        publishedAt: video?.publishedAt || row.date,
        timeZone,
      });
      if (chosen && dateKey(row.date) !== dateKey(chosen) && machineOwnedDate(row)) {
        fields.date = { from: dateKey(row.date), to: dateKey(chosen) };
        if (!row.syncedDate || dateKey(row.syncedDate) === dateKey(row.date) || dateKey(row.syncedDate) !== dateKey(chosen)) {
          fields.syncedDate = { from: row.syncedDate ? dateKey(row.syncedDate) : "", to: dateKey(chosen) };
        }
      }
    }

    if (Object.keys(fields).length > 0) {
      changes.push({
        id: row.id,
        youtubeVideoId: row.youtubeVideoId || "",
        title: fields.title?.to || row.title,
        fields,
      });
    }
  }

  return { changes };
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === "\"") {
        if (text[index + 1] === "\"") {
          field += "\"";
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === "\"") {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows;
  if (!header) return [];
  return body
    .filter((columns) => columns.some((value) => value !== ""))
    .map((columns) => {
      const record = {};
      header.forEach((key, index) => {
        record[key] = columns[index] ?? "";
      });
      return record;
    });
}

export function backupRowToSermon(record) {
  return {
    ...record,
    baserowId: record.baserowId ? Number(record.baserowId) : null,
    date: parseBackupDate(record.date),
    syncedDate: parseBackupDate(record.syncedDate),
  };
}

function backupFor(row, backupByBaserow, backupByYoutube) {
  if (row.baserowId != null && backupByBaserow.has(String(row.baserowId))) {
    return backupByBaserow.get(String(row.baserowId));
  }
  if (!row.youtubeVideoId || !backupByYoutube.has(row.youtubeVideoId)) return null;
  const backup = backupByYoutube.get(row.youtubeVideoId);
  if (backup.baserowId != null && String(backup.baserowId) !== String(row.baserowId || "")) return null;
  return backup;
}

function titleDamaged(row) {
  return isDerivedPartTitle(row.title) || isDerivedPartTitle(row.syncedTitle);
}

function machineOwnedDate(row) {
  if (!row.syncedDate) return true;
  return dateKey(row.date) === dateKey(row.syncedDate);
}

function parseBackupDate(value) {
  if (!value) return null;
  const date = new Date(String(value).replace(" ", "T") + (String(value).includes("Z") ? "" : "Z"));
  return Number.isNaN(date.getTime()) ? null : date;
}
