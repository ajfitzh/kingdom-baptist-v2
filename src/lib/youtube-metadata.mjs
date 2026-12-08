const BOOKS = [
  "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth",
  "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra",
  "Nehemiah", "Esther", "Job", "Psalm", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon",
  "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
  "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah",
  "Malachi", "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians",
  "2 Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians", "1 Thessalonians",
  "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James",
  "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation",
];

const BOOK_PATTERN = BOOKS
  .slice()
  .sort((a, b) => b.length - a.length)
  .map((book) => book.replace(/\s+/g, "\\s+"))
  .join("|");

const SCRIPTURE_PATTERN = new RegExp(
  `\\b(${BOOK_PATTERN})\\s+(\\d{1,3})(?::(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3})(?::(\\d{1,3}))?)?)?`,
  "gi",
);

const GENERIC_TITLE = /^(kbc|kingdom baptist(?: church)?|kingdom church|kingdom|worship|sunday(?: service| worship| livestream)?|livestream|live stream|live|untitled|video)$/i;

const NAME_PATTERN = "([A-Z][A-Za-z.'’\\-]+(?:\\s+[A-Z][A-Za-z.'’\\-]+){0,3})";

const DEFAULT_TIME_ZONE = "America/New_York";

export function youtubeVideoId(input) {
  if (input == null) return null;
  const value = String(input).trim();
  if (/^[\w-]{11}$/.test(value)) return value;

  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return isVideoId(id) ? id : null;
    }
    if (!host.endsWith("youtube.com") && host !== "youtube-nocookie.com") return null;
    const queryId = url.searchParams.get("v");
    if (isVideoId(queryId)) return queryId;
    const parts = url.pathname.split("/").filter(Boolean);
    const marker = parts.findIndex((part) => ["embed", "live", "shorts", "v"].includes(part));
    const id = marker >= 0 ? parts[marker + 1] : null;
    return isVideoId(id) ? id : null;
  } catch {
    return null;
  }
}

export function youtubeWatchUrl(id) {
  return `https://www.youtube.com/watch?v=${id}`;
}

export function youtubeEmbedUrl(input) {
  const id = youtubeVideoId(input);
  return id ? `https://www.youtube.com/embed/${id}` : null;
}

export function parseSermonMetadata({ title, description, actualStartTime, publishedAt, timeZone = DEFAULT_TIME_ZONE }) {
  const rawTitle = String(title || "").trim();
  const rawDescription = String(description || "").trim();
  const text = [rawTitle, rawDescription].filter(Boolean).join("\n");
  const scripture = extractScripture(text);
  const speaker = extractSpeaker(text);
  const series = extractSeries(text);
  const date = chooseSermonDate({
    title: rawTitle,
    description: rawDescription,
    actualStartTime,
    publishedAt,
    timeZone,
  });

  return {
    title: cleanTitle(rawTitle, { scripture, speaker, series }),
    speaker: speaker || "",
    scripture,
    series,
    description: rawDescription,
    date,
  };
}

export function chooseSermonDate({
  title,
  description,
  actualStartTime,
  publishedAt,
  timeZone = DEFAULT_TIME_ZONE,
}) {
  const actual = actualStartTime ? churchCalendarDate(actualStartTime, timeZone) : null;
  if (actual) return actual;

  const upload = publishedAt ? churchCalendarDate(publishedAt, timeZone) : null;
  const explicit = extractExplicitDate([title, description].filter(Boolean).join("\n"), upload);
  if (explicit) return explicit;

  const adjusted = sundayAfterUpload(title, description, upload);
  if (adjusted) return adjusted;
  return upload;
}

export function isGenericSermonTitle(title) {
  return GENERIC_TITLE.test(String(title || "").trim());
}

export function isDerivedPartTitle(title) {
  return /^sunday worship \(part \d+\)$/i.test(String(title || "").trim());
}

export function churchCalendarDate(input, timeZone = DEFAULT_TIME_ZONE) {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  let year = read("year");
  let month = read("month");
  let day = read("day");
  const hour = read("hour");

  // A Sunday livestream that finishes after midnight should stay on Sunday.
  if (hour < 5) {
    const previous = new Date(Date.UTC(year, month - 1, day));
    previous.setUTCDate(previous.getUTCDate() - 1);
    year = previous.getUTCFullYear();
    month = previous.getUTCMonth() + 1;
    day = previous.getUTCDate();
  }

  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

export function mergeSyncedSermon(existing, incoming) {
  const title = applySyncedField(existing?.title, existing?.syncedTitle, incoming.title);
  const speaker = applySyncedField(existing?.speaker, existing?.syncedSpeaker, incoming.speaker);
  const date = applySyncedField(existing?.date, existing?.syncedDate, incoming.date, { date: true });
  const scripture = applySyncedField(existing?.scripture, existing?.syncedScripture, incoming.scripture);
  const series = applySyncedField(existing?.series, existing?.syncedSeries, incoming.series);
  const description = applySyncedField(existing?.description, existing?.syncedDescription, incoming.description);
  const videoUrl = applySyncedField(existing?.videoUrl, existing?.syncedVideoUrl, incoming.videoUrl);

  const changed = [title, speaker, date, scripture, series, description, videoUrl].some((field) => field.changed);

  return {
    changed,
    data: {
      title: title.value || "Sunday Worship",
      speaker: titleString(speaker.value),
      date: date.value,
      scripture: emptyToNull(scripture.value),
      series: emptyToNull(series.value),
      description: titleString(description.value),
      videoUrl: emptyToNull(videoUrl.value),
      youtubeVideoId: incoming.youtubeVideoId,
      kind: incoming.kind || existing?.kind || "video",
      syncedTitle: title.synced,
      syncedSpeaker: speaker.synced,
      syncedDate: date.synced,
      syncedScripture: scripture.synced,
      syncedSeries: series.synced,
      syncedDescription: description.synced,
      syncedVideoUrl: videoUrl.synced,
      lastSyncedAt: new Date(),
    },
  };
}

export function preferImportedValue(current, synced, imported, { date = false } = {}) {
  if (isEmpty(imported)) return current ?? (date ? null : "");
  if (isEmpty(current)) return imported;
  if (synced != null && sameValue(current, synced, date)) return imported;
  return current;
}

function applySyncedField(current, synced, incoming, { date = false } = {}) {
  if (synced == null) {
    if (!isEmpty(current)) {
      return { value: current, synced: incoming ?? null, changed: false };
    }
    return { value: incoming ?? (date ? null : ""), synced: incoming ?? null, changed: !isEmpty(incoming) };
  }

  if (!sameValue(current, synced, date)) {
    return { value: current, synced, changed: false };
  }

  const changed = !sameValue(current, incoming, date);
  return { value: incoming ?? (date ? null : ""), synced: incoming ?? null, changed };
}

function extractScripture(text) {
  const found = [];
  for (const match of text.matchAll(SCRIPTURE_PATTERN)) {
    const book = match[1].replace(/\s+/g, " ");
    const chapter = match[2];
    const verse = match[3];
    const end = match[4];
    let reference = `${canonicalBook(book)} ${chapter}`;
    if (verse) reference += `:${verse}`;
    if (end) reference += verse && match[5] ? `-${end}:${match[5]}` : `-${end}`;
    if (!found.includes(reference)) found.push(reference);
    if (found.length === 3) break;
  }
  return found.length ? found.join("; ") : null;
}

function extractSpeaker(text) {
  const [title, ...rest] = String(text || "").split("\n");
  return speakerIn(title) || speakerIn(rest.join("\n"));
}

function speakerIn(text) {
  if (!text) return null;
  const labeled = text.match(new RegExp(`\\b(?:guest\\s+speaker|speaker|preacher|preaching)\\s*[:\\-]\\s*${NAME_PATTERN}`, "i"));
  const pastor = text.match(new RegExp(`\\b(?:pastor|rev\\.?|reverend)\\s+${NAME_PATTERN}`, "i"));
  const name = (labeled || pastor)?.[1]?.trim();
  if (!name || /^(sunday|worship|church|kbc)$/i.test(name)) return null;
  return name;
}

function extractSeries(text) {
  const labeled = text.match(/(?:^|\n|\|)\s*series\s*:\s*([^|\n]+)/i);
  const phrase = text.match(/\b(?:part of|from) (?:the |our )?([^|\n.]{2,80}?) series\b/i);
  const value = (labeled || phrase)?.[1]?.trim();
  return value || null;
}

function extractExplicitDate(text, upload) {
  const month = text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (month) return dated(Number(month[3]), monthIndex(month[1]), Number(month[2]));

  const abbrev = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (abbrev) {
    const date = dated(Number(abbrev[3]), monthIndex(abbrev[1]), Number(abbrev[2]));
    // A copied outline can name another sermon. Trust a short month name only when
    // it lands near the upload, as with "Dec 22, 2024" posted two days later.
    if (date && (!upload || withinDays(date, upload, 21))) return date;
  }

  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return dated(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

  const slash = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (slash) return dated(Number(slash[3]), Number(slash[1]) - 1, Number(slash[2]));

  return null;
}

function dated(year, month, day) {
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return new Date(Date.UTC(year, month, day, 12, 0, 0));
}

function withinDays(left, right, days) {
  return Math.abs(left.getTime() - right.getTime()) <= days * 24 * 60 * 60 * 1000;
}

function cleanTitle(rawTitle, { scripture, speaker, series }) {
  const segments = rawTitle
    .split(/\s*(?:\||—|–)\s*/)
    .map((segment) => segment.trim())
    .filter(Boolean)
    .filter((segment) => !isMetaSegment(segment, { scripture, speaker, series }));

  if (segments.length === 0 || segments.every((segment) => GENERIC_TITLE.test(segment))) {
    const original = String(rawTitle || "").trim();
    if (original && !GENERIC_TITLE.test(original)) return original;
    return "Sunday Worship";
  }
  return segments.join(" — ");
}

function sundayAfterUpload(title, description, upload) {
  if (!upload) return null;
  const text = `${title || ""}\n${description || ""}`;
  if (!/\beaster sunday\b|\bsunday\b/i.test(text)) return null;
  const day = upload.getUTCDay();
  if (day === 0 || day > 3) return null;
  const sunday = new Date(upload);
  sunday.setUTCDate(sunday.getUTCDate() - day);
  return sunday;
}

function isMetaSegment(segment, { scripture, speaker, series }) {
  if (GENERIC_TITLE.test(segment)) return true;
  if (speaker && segment.toLowerCase().includes(speaker.toLowerCase()) && /pastor|speaker|rev|preacher/i.test(segment)) return true;
  if (scripture && segment.toLowerCase().includes(scripture.toLowerCase())) return true;
  if (/^series\s*:/i.test(segment)) return true;
  if (series && segment.toLowerCase() === series.toLowerCase()) return true;
  return false;
}

function canonicalBook(book) {
  const match = BOOKS.find((name) => name.toLowerCase() === book.toLowerCase());
  return match || book;
}

function monthIndex(name) {
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const normalized = name.toLowerCase().replace(/\./g, "");
  const full = months.indexOf(normalized);
  if (full >= 0) return full;
  const short = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  return short[normalized] ?? -1;
}

function isVideoId(value) {
  return typeof value === "string" && /^[\w-]{11}$/.test(value);
}

function isEmpty(value) {
  return value == null || value === "";
}

function sameValue(left, right, date) {
  if (date) {
    const a = left instanceof Date ? left : left ? new Date(left) : null;
    const b = right instanceof Date ? right : right ? new Date(right) : null;
    if (!a && !b) return true;
    if (!a || !b || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
    return a.getTime() === b.getTime();
  }
  return titleString(left) === titleString(right);
}

function titleString(value) {
  return value == null ? "" : String(value);
}

function emptyToNull(value) {
  return value == null || value === "" ? null : value;
}
