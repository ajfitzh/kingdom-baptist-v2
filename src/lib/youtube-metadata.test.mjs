import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseSermonDate,
  churchCalendarDate,
  isDerivedPartTitle,
  isGenericSermonTitle,
  mergeSyncedSermon,
  parseSermonMetadata,
  preferImportedValue,
  youtubeEmbedUrl,
  youtubeVideoId,
  youtubeWatchUrl,
} from "./youtube-metadata.mjs";

test("reads youtube ids from the common url shapes", () => {
  assert.equal(youtubeVideoId("YlhT1nQ_-eU"), "YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://www.youtube.com/watch?v=YlhT1nQ_-eU&t=12s"), "YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://youtu.be/YlhT1nQ_-eU"), "YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://www.youtube.com/live/YlhT1nQ_-eU"), "YlhT1nQ_-eU");
  assert.equal(youtubeVideoId("https://www.youtube.com/shorts/YlhT1nQ_-eU"), "YlhT1nQ_-eU");
  assert.equal(youtubeEmbedUrl("https://youtu.be/YlhT1nQ_-eU"), "https://www.youtube.com/embed/YlhT1nQ_-eU");
  assert.equal(youtubeWatchUrl(youtubeVideoId("https://youtu.be/YlhT1nQ_-eU")), "https://www.youtube.com/watch?v=YlhT1nQ_-eU");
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

test("an explicit date beats the upload date, and a live start beats both", () => {
  const endTimes = chooseSermonDate({
    title: "End Times (Dispensation) October 18, 2020",
    description: "",
    publishedAt: "2020-10-25T15:00:00.000Z",
  });
  assert.equal(endTimes.toISOString(), "2020-10-18T12:00:00.000Z");

  const easter = chooseSermonDate({
    title: "Christ is Victorious! Easter Sunday",
    description: "Streamed Live on April 17, 2022",
    publishedAt: "2022-04-19T15:00:00.000Z",
  });
  assert.equal(easter.toISOString(), "2022-04-17T12:00:00.000Z");

  const easterWithoutNumber = chooseSermonDate({
    title: "Christ is Victorious! Easter Sunday",
    description: "Streamed live",
    publishedAt: "2022-04-19T15:00:00.000Z",
  });
  assert.equal(easterWithoutNumber.toISOString(), "2022-04-17T12:00:00.000Z");

  const lesson = chooseSermonDate({
    title: "A Lesson in Faith (Matthew 1:18 - 25)",
    description: "Streamed Live December 29, 2025",
    actualStartTime: "2025-12-29T16:00:00.000Z",
    publishedAt: "2025-12-30T15:00:00.000Z",
  });
  assert.equal(lesson.toISOString(), "2025-12-29T12:00:00.000Z");

  const copiedOutline = chooseSermonDate({
    title: "Stewarding the Truth, 1 Tim 3:14 - 16",
    description: "Streamed Live Jan 12, 2025",
    publishedAt: "2025-10-26T16:00:00.000Z",
  });
  assert.equal(copiedOutline.toISOString(), "2025-10-26T12:00:00.000Z");

  const abbreviated = chooseSermonDate({
    title: "The Savior is Born (Luke 2:1 - 14)",
    description: "Streamed Live Dec 22, 2024",
    publishedAt: "2024-12-24T16:00:00.000Z",
  });
  assert.equal(abbreviated.toISOString(), "2024-12-22T12:00:00.000Z");
});

test("kingdom is a generic title and The Kingdom is not", () => {
  assert.equal(isGenericSermonTitle("Kingdom"), true);
  assert.equal(isGenericSermonTitle("KBC"), true);
  assert.equal(isGenericSermonTitle("Sunday Worship"), true);
  assert.equal(isGenericSermonTitle("The Kingdom"), false);
  assert.equal(isDerivedPartTitle("Sunday Worship (Part 2)"), true);
  assert.equal(isDerivedPartTitle("The Kingdom"), false);
});

test("a scripture reference stays as the sermon title", () => {
  const parsed = parseSermonMetadata({
    title: "I Peter 3:18",
    description: "",
    publishedAt: "2021-11-14T16:00:00.000Z",
  });
  assert.equal(parsed.title, "I Peter 3:18");
});

test("church dates before 5am eastern belong to the previous day", () => {
  assert.equal(churchCalendarDate("2026-12-06T14:22:34+00:00").toISOString(), "2026-12-06T12:00:00.000Z");
  assert.equal(churchCalendarDate("2026-12-07T05:13:57+00:00").toISOString(), "2026-12-06T12:00:00.000Z");
});
