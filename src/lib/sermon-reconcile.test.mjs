import assert from "node:assert/strict";
import test from "node:test";
import { broadcastStatus, reconcileSermons } from "./sermon-reconcile.mjs";

const NOW = new Date("2026-12-07T18:00:00.000Z");

test("scheduled and unscheduled broadcasts are not aired", () => {
  assert.equal(broadcastStatus({
    liveBroadcastContent: "upcoming",
    scheduledStartTime: "2026-12-13T15:00:00.000Z",
  }, NOW), "upcoming");
  assert.equal(broadcastStatus({
    liveBroadcastContent: "upcoming",
  }, NOW), "unscheduled");
  assert.equal(broadcastStatus({
    liveBroadcastContent: "none",
    actualStartTime: "2026-12-06T15:00:00.000Z",
  }, NOW), "aired");
});

test("the reported rollout is cleaned up in one pass and stays clean", () => {
  const baserow = [
    sermon({ id: 1, title: "Walking in Faith", date: "2023-04-09", baserowId: 1, videoUrl: "https://example.com/sermons/faith" }),
    sermon({ id: 2, title: "Hope for the Future", date: "2023-05-14", baserowId: 2, videoUrl: "https://example.com/sermons/hope" }),
    sermon({ id: 3, title: "Living in Community", date: "2023-06-18", baserowId: 3, videoUrl: null }),
    sermon({ id: 4, title: "The Joy of Giving", date: "2023-07-23", baserowId: 4, series: "Giving Series", videoUrl: "https://example.com/sermons/joy-giving" }),
    sermon({
      id: 5,
      title: "The Power of Grace",
      date: "2023-03-12",
      baserowId: 5,
      series: "Grace Series",
      speaker: "Pastor Jonathan",
      youtubeVideoId: "hHq02y6JUbg",
      videoUrl: "https://www.youtube.com/watch?v=hHq02y6JUbg",
    }),
  ];
  const existingYoutube = [
    sermon({ id: 10, title: "Sunday Worship", date: "2023-04-09", youtubeVideoId: "faithVid0001", source: "youtube", syncedTitle: "Sunday Worship" }),
    sermon({ id: 11, title: "Sunday Worship", date: "2023-05-14", youtubeVideoId: "hopeVid00001", source: "youtube", syncedTitle: "Sunday Worship" }),
    sermon({ id: 12, title: "Sunday Worship", date: "2023-06-18", youtubeVideoId: "commVid00001", source: "youtube", syncedTitle: "Sunday Worship" }),
    sermon({ id: 13, title: "Sunday Worship", date: "2023-07-23", youtubeVideoId: "joyVid000001", source: "youtube", syncedTitle: "Sunday Worship" }),
    sermon({ id: 14, title: "Sunday Worship", date: "2023-03-12", youtubeVideoId: "graceDayVid1", source: "youtube", syncedTitle: "Sunday Worship" }),
    sermon({ id: 15, title: "Sunday Worship", date: "2026-12-06", youtubeVideoId: "mainDec6Vid1", source: "youtube", kind: "livestream", syncedTitle: "Sunday Worship" }),
    sermon({ id: 16, title: "Sunday Worship", date: "2026-12-06", youtubeVideoId: "FYsphFLRe9I", source: "youtube", kind: "livestream", syncedTitle: "Sunday Worship" }),
    sermon({ id: 17, title: "Sunday Worship", date: "2026-12-06", youtubeVideoId: "Gxm6VKuJlO4", source: "youtube", kind: "livestream", syncedTitle: "Sunday Worship" }),
    sermon({ id: 18, title: "Sunday Worship", date: "2026-12-06", youtubeVideoId: "AJF96j88368", source: "youtube", kind: "livestream", syncedTitle: "Sunday Worship" }),
    sermon({ id: 19, title: "Sunday Worship", date: "2026-12-06", youtubeVideoId: "K_oicVtKcuY", source: "youtube", kind: "livestream", syncedTitle: "Sunday Worship" }),
    sermon({ id: 20, title: "Stewarding the Truth", date: "2026-12-06", youtubeVideoId: "UwhYdpEYzbg", source: "youtube", syncedTitle: "Stewarding the Truth" }),
    sermon({ id: 21, title: "Sunday Worship", date: "2026-12-06", youtubeVideoId: "shortClip0001", source: "youtube", syncedTitle: "Sunday Worship" }),
    sermon({ id: 22, title: "Sunday Worship", date: "2026-11-29", youtubeVideoId: "partA0000001", source: "youtube", syncedTitle: "Sunday Worship" }),
    sermon({ id: 23, title: "Sunday Worship", date: "2026-11-29", youtubeVideoId: "partB0000001", source: "youtube", syncedTitle: "Sunday Worship" }),
  ];

  const videos = [
    upload("faithVid0001", "2023-04-09T15:00:00.000Z", 50 * 60),
    upload("hopeVid00001", "2023-05-14T15:00:00.000Z", 48 * 60),
    upload("commVid00001", "2023-06-18T15:00:00.000Z", 52 * 60),
    upload("joyVid000001", "2023-07-23T15:00:00.000Z", 47 * 60),
    upload("graceDayVid1", "2023-03-12T15:00:00.000Z", 55 * 60),
    upload("hHq02y6JUbg", "2026-02-08T15:00:00.000Z", 46 * 60),
    upload("mainDec6Vid1", "2026-12-06T15:30:00.000Z", 58 * 60),
    upload("shortClip0001", "2026-12-06T16:40:00.000Z", 6 * 60),
    upload("partA0000001", "2026-11-29T15:00:00.000Z", 40 * 60),
    upload("partB0000001", "2026-11-29T17:00:00.000Z", 42 * 60),
    premiere("FYsphFLRe9I", "2026-12-13T15:00:00.000Z"),
    premiere("Gxm6VKuJlO4", "2026-12-20T15:00:00.000Z"),
    premiere("AJF96j88368", "2026-12-27T15:00:00.000Z"),
    premiere("K_oicVtKcuY", "2027-01-03T15:00:00.000Z"),
    unscheduled("UwhYdpEYzbg", "Stewarding the Truth"),
  ];

  const first = reconcileSermons({ sermons: [...baserow, ...existingYoutube], videos, now: NOW });
  const visible = first.sermons.filter((row) => row.kind !== "upcoming" && row.kind !== "clip");
  const latest = visible.slice().sort((a, b) => b.date - a.date)[0];

  assert.equal(latest.youtubeVideoId, "mainDec6Vid1");
  assert.equal(latest.title, "Sunday Worship");
  for (const id of ["FYsphFLRe9I", "Gxm6VKuJlO4", "AJF96j88368", "K_oicVtKcuY", "UwhYdpEYzbg"]) {
    assert.equal(first.sermons.find((row) => row.youtubeVideoId === id).kind, "upcoming");
  }
  assert.equal(first.sermons.find((row) => row.youtubeVideoId === "shortClip0001").kind, "clip");

  const grace = first.sermons.find((row) => row.title === "The Power of Grace");
  assert.equal(grace.youtubeVideoId, "graceDayVid1");
  assert.equal(dateOnly(grace.date), "2023-03-12");
  assert.equal(grace.speaker, "Pastor Jonathan");
  assert.equal(first.sermons.find((row) => row.youtubeVideoId === "hHq02y6JUbg").date.toISOString().slice(0, 10), "2026-02-08");
  assert.equal(first.sermons.some((row) => row.id === 14), false);

  const joy = first.sermons.find((row) => row.title === "The Joy of Giving");
  assert.equal(joy.youtubeVideoId, "joyVid000001");
  assert.equal(joy.series, "Giving Series");
  assert.equal(joy.videoUrl, "https://www.youtube.com/watch?v=joyVid000001");
  assert.equal(first.sermons.some((row) => row.id === 13), false);

  const parts = visible
    .filter((row) => dateOnly(row.date) === "2026-11-29")
    .sort((a, b) => a.title.localeCompare(b.title));
  assert.deepEqual(parts.map((row) => row.title), ["Sunday Worship (Part 1)", "Sunday Worship (Part 2)"]);
  assert.deepEqual(parts.map((row) => row.syncedTitle), ["Sunday Worship", "Sunday Worship"]);

  assert.equal(first.log.conflicts.length, 0);
  assert.ok(first.log.hidden.includes("UwhYdpEYzbg"));
  assert.ok(first.log.unlinked.some((item) => item.youtubeVideoId === "hHq02y6JUbg" && item.reason === "date-mismatch"));

  const saved = first.sermons.map((row, index) => ({ ...row, id: row.id > 0 ? row.id : 1000 + index, _new: false }));
  const second = reconcileSermons({ sermons: saved, videos, now: NOW });
  assert.deepEqual(titlesById(second), titlesById({ sermons: saved }));
  assert.deepEqual(kindsByVideo(second), kindsByVideo({ sermons: saved }));
  assert.equal(second.log.merged.length, 0);
  assert.equal(second.log.conflicts.length, 0);
});

test("part labels never replace a descriptive title or its synced source", () => {
  const result = reconcileSermons({
    now: NOW,
    sermons: [
      sermon({
        id: 1,
        title: "I Peter 3:18",
        syncedTitle: "I Peter 3:18",
        date: "2021-11-14",
        youtubeVideoId: "20mW7tQPqHA",
        source: "youtube",
      }),
      sermon({
        id: 2,
        title: "The Kingdom",
        syncedTitle: "The Kingdom",
        date: "2021-11-14",
        youtubeVideoId: "75h2ny6oyZc",
        source: "youtube",
      }),
    ],
    videos: [
      upload("20mW7tQPqHA", "2021-11-14T16:00:00.000Z", 40 * 60, "I Peter 3:18"),
      upload("75h2ny6oyZc", "2021-11-14T18:00:00.000Z", 42 * 60, "The Kingdom"),
    ],
  });

  const peter = result.sermons.find((row) => row.youtubeVideoId === "20mW7tQPqHA");
  const kingdom = result.sermons.find((row) => row.youtubeVideoId === "75h2ny6oyZc");
  assert.equal(peter.title, "I Peter 3:18");
  assert.equal(peter.syncedTitle, "I Peter 3:18");
  assert.equal(kingdom.title, "The Kingdom");
  assert.equal(kingdom.syncedTitle, "The Kingdom");
  assert.equal(result.log.retitled.length, 0);
});

test("a part label already stored as the source is replaced by the youtube title", () => {
  const result = reconcileSermons({
    now: NOW,
    sermons: [
      sermon({
        id: 1,
        title: "Sunday Worship (Part 1)",
        syncedTitle: "Sunday Worship (Part 1)",
        date: "2021-11-14",
        youtubeVideoId: "20mW7tQPqHA",
        source: "youtube",
      }),
      sermon({
        id: 2,
        title: "Sunday Worship (Part 2)",
        syncedTitle: "Sunday Worship (Part 2)",
        date: "2021-11-14",
        youtubeVideoId: "75h2ny6oyZc",
        source: "youtube",
      }),
      sermon({
        id: 3,
        title: "Sunday Worship (Part 1)",
        syncedTitle: "Sunday Worship (Part 1)",
        date: "2026-11-29",
        youtubeVideoId: "partA0000001",
        source: "youtube",
      }),
      sermon({
        id: 4,
        title: "Sunday Worship (Part 2)",
        syncedTitle: "Sunday Worship (Part 2)",
        date: "2026-11-29",
        youtubeVideoId: "partB0000001",
        source: "youtube",
      }),
    ],
    videos: [
      upload("20mW7tQPqHA", "2021-11-14T16:00:00.000Z", 40 * 60, "I Peter 3:18"),
      upload("75h2ny6oyZc", "2021-11-14T18:00:00.000Z", 42 * 60, "The Kingdom"),
      upload("partA0000001", "2026-11-29T15:00:00.000Z", 40 * 60, "KBC"),
      upload("partB0000001", "2026-11-29T17:00:00.000Z", 42 * 60, "Kingdom"),
    ],
  });

  const peter = result.sermons.find((row) => row.youtubeVideoId === "20mW7tQPqHA");
  const kingdom = result.sermons.find((row) => row.youtubeVideoId === "75h2ny6oyZc");
  assert.equal(peter.title, "I Peter 3:18");
  assert.equal(peter.syncedTitle, "I Peter 3:18");
  assert.equal(kingdom.title, "The Kingdom");
  assert.equal(kingdom.syncedTitle, "The Kingdom");

  const parts = result.sermons
    .filter((row) => dateOnly(row.date) === "2026-11-29")
    .sort((a, b) => a.title.localeCompare(b.title));
  assert.deepEqual(parts.map((row) => row.title), ["Sunday Worship (Part 1)", "Sunday Worship (Part 2)"]);
  assert.deepEqual(parts.map((row) => row.syncedTitle), ["Sunday Worship", "Sunday Worship"]);
});

test("a date with two full services is logged instead of merged", () => {
  const result = reconcileSermons({
    now: NOW,
    sermons: [
      sermon({ id: 1, title: "The Joy of Giving", date: "2026-11-29", baserowId: 4, videoUrl: "https://example.com/joy" }),
    ],
    videos: [
      upload("partA0000001", "2026-11-29T15:00:00.000Z", 40 * 60),
      upload("partB0000001", "2026-11-29T17:00:00.000Z", 42 * 60),
    ],
  });

  const joy = result.sermons.find((row) => row.baserowId === 4);
  assert.equal(joy.youtubeVideoId, null);
  assert.equal(result.log.conflicts.length, 1);
  assert.deepEqual(result.log.conflicts[0].videos.sort(), ["partA0000001", "partB0000001"]);
});

function sermon(overrides) {
  return {
    title: "Sunday Worship",
    speaker: "",
    scripture: null,
    series: null,
    description: "",
    videoUrl: null,
    youtubeVideoId: null,
    kind: "video",
    baserowId: null,
    source: overrides.baserowId ? "baserow" : "youtube",
    syncedTitle: null,
    syncedSpeaker: null,
    syncedDate: null,
    syncedScripture: null,
    syncedSeries: null,
    syncedDescription: null,
    syncedVideoUrl: null,
    ...overrides,
    date: new Date(`${overrides.date}T12:00:00.000Z`),
  };
}

function upload(id, actualStartTime, durationSeconds, title = "KBC") {
  return {
    youtubeVideoId: id,
    title,
    description: "Worship",
    publishedAt: actualStartTime,
    actualStartTime,
    scheduledStartTime: null,
    liveBroadcastContent: "none",
    durationSeconds,
    videoUrl: `https://www.youtube.com/watch?v=${id}`,
  };
}

function premiere(id, scheduledStartTime) {
  return {
    youtubeVideoId: id,
    title: "KBC",
    description: "Worship",
    publishedAt: "2026-12-06T14:20:00.000Z",
    actualStartTime: null,
    scheduledStartTime,
    liveBroadcastContent: "upcoming",
    durationSeconds: null,
    videoUrl: `https://www.youtube.com/watch?v=${id}`,
  };
}

function unscheduled(id, title) {
  return {
    youtubeVideoId: id,
    title,
    description: "",
    publishedAt: "2026-12-06T14:20:00.000Z",
    actualStartTime: null,
    scheduledStartTime: null,
    liveBroadcastContent: "upcoming",
    durationSeconds: null,
    videoUrl: `https://www.youtube.com/watch?v=${id}`,
  };
}

function dateOnly(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function titlesById(result) {
  return result.sermons.map((row) => [row.youtubeVideoId, row.title]).sort();
}

function kindsByVideo(result) {
  return result.sermons.map((row) => [row.youtubeVideoId, row.kind]).sort();
}
