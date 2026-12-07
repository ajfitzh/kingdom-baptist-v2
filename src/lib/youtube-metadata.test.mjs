import assert from "node:assert/strict";
import test from "node:test";
import {
  churchCalendarDate,
  mergeSyncedSermon,
  parseSermonMetadata,
  preferImportedValue,
  youtubeEmbedUrl,
  youtubeVideoId,
} from "./youtube-metadata.mjs";

test("reads youtube ids from the common url shapes", () => {
  assert.equal(youtubeVideoId("YlhT1nQ_-eU"), "YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://www.youtube.com/watch?v=YlhT1nQ_-eU&t=12s"), "YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://youtu.be/YlhT1nQ_-eU"), "YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://www.youtube.com/live/YlhT1nQ_-eU"), "YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://www.youtube.com/shorts/YlhT1nQ_-eU"), "YlhT1nQ_-eU");
  assert.equal(youtubeEmbedUrl("https://youtu.be/YlhT1nQ_-eU"), "https://www.youtube.com/embed/YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://example.com/watch?v=YlhT1nQ_-eU"), null);
});

test("turns a bare KBC livestream into a dated Sunday service", () => {
  const parsed = parseSermonMetadata({
    title: "KBC",
    description: "Worship",
    publishedAt: "2026-12-07T05:13:57+00:00",
  });

  assert.equal(parsed.title, "Sunday Worship");
  assert.equal(parsed.speaker, "");
  assert.equal(parsed.scripture, null);
  assert.equal(parsed.series, null);
  assert.equal(parsed.date.toISOString(), "2026-12-06T12:00:00.000Z");
});

test("parses a messy title without dropping an explicit date", () => {
  const parsed = parseSermonMetadata({
    title: "The Joy of Giving | Pastor Jonathan Williams | Romans 12:1-2 | Series: Grace",
    description: "Sunday, December 6, 2026.",
    publishedAt: "2026-12-07T05:13:57+00:00",
  });

  assert.equal(parsed.title, "The Joy of Giving");
  assert.equal(parsed.speaker, "Jonathan Williams");
  assert.equal(parsed.scripture, "Romans 12:1-2");
  assert.equal(parsed.series, "Grace");
  assert.equal(parsed.date.toISOString(), "2026-12-06T12:00:00.000Z");
});

test("keeps a hand-edited sermon when the next sync sees a generic youtube title", () => {
  const merged = mergeSyncedSermon(
    {
      title: "The Joy of Giving",
      syncedTitle: "Sunday Worship",
      speaker: "Pastor Jonathan",
      syncedSpeaker: "",
      date: new Date("2023-07-23T12:00:00.000Z"),
      syncedDate: new Date("2026-12-06T12:00:00.000Z"),
      scripture: "Romans 12",
      syncedScripture: null,
      series: null,
      syncedSeries: null,
      description: "Edited notes",
      syncedDescription: "Worship",
      videoUrl: "https://youtu.be/YlhT1nQ_-eU",
      syncedVideoUrl: "https://www.youtube.com/watch?v=YlhT1nQ_-eU",
    },
    {
      title: "Sunday Worship",
      speaker: "",
      date: new Date("2026-12-06T12:00:00.000Z"),
      scripture: null,
      series: null,
      description: "Worship",
      videoUrl: "https://www.youtube.com/watch?v=YlhT1nQ_-eU",
      youtubeVideoId: "YlhT1nQ_-eU",
      kind: "livestream",
    },
  );

  assert.equal(merged.data.title, "The Joy of Giving");
  assert.equal(merged.data.speaker, "Pastor Jonathan");
  assert.equal(merged.data.scripture, "Romans 12");
  assert.equal(merged.data.description, "Edited notes");
  assert.equal(merged.data.date.toISOString(), "2023-07-23T12:00:00.000Z");
  assert.equal(merged.data.syncedTitle, "Sunday Worship");
});

test("updates a sermon that still matches the last synced values", () => {
  const merged = mergeSyncedSermon(
    {
      title: "Sunday Worship",
      syncedTitle: "Sunday Worship",
      speaker: "",
      syncedSpeaker: "",
      date: new Date("2026-11-29T12:00:00.000Z"),
      syncedDate: new Date("2026-11-29T12:00:00.000Z"),
      scripture: null,
      syncedScripture: null,
      series: null,
      syncedSeries: null,
      description: "Worship",
      syncedDescription: "Worship",
      videoUrl: "https://www.youtube.com/watch?v=YlhT1nQ_-eU",
      syncedVideoUrl: "https://www.youtube.com/watch?v=YlhT1nQ_-eU",
    },
    {
      title: "Hope for Monday",
      speaker: "Jonathan",
      date: new Date("2026-12-06T12:00:00.000Z"),
      scripture: "John 3:16",
      series: null,
      description: "Worship\nPastor Jonathan\nJohn 3:16",
      videoUrl: "https://www.youtube.com/watch?v=YlhT1nQ_-eU",
      youtubeVideoId: "YlhT1nQ_-eU",
      kind: "video",
    },
  );

  assert.equal(merged.changed, true);
  assert.equal(merged.data.title, "Hope for Monday");
  assert.equal(merged.data.speaker, "Jonathan");
  assert.equal(merged.data.scripture, "John 3:16");
});

test("lets a baserow title replace an untouched youtube title", () => {
  assert.equal(preferImportedValue("Sunday Worship", "Sunday Worship", "The Joy of Giving"), "The Joy of Giving");
  assert.equal(preferImportedValue("Hand edited", "Sunday Worship", "The Joy of Giving"), "Hand edited");
  assert.equal(preferImportedValue("", null, "The Joy of Giving"), "The Joy of Giving");
});

test("church dates before 5am eastern belong to the previous day", () => {
  assert.equal(churchCalendarDate("2026-12-06T14:22:34+00:00").toISOString(), "2026-12-06T12:00:00.000Z");
  assert.equal(churchCalendarDate("2026-12-07T05:13:57+00:00").toISOString(), "2026-12-06T12:00:00.000Z");
});
