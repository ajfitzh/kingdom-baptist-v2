import assert from "node:assert/strict";
import test from "node:test";
import { backupRowToSermon, parseCsv, planSermonRepair } from "./sermon-repair.mjs";

test("repairs part labels without undoing the good sync", () => {
  const backup = [
    row({
      id: 65,
      title: "Stewarding the Truth, 1 Tim 3:14 - 16",
      syncedTitle: "Stewarding the Truth, 1 Tim 3:14 - 16",
      date: "2025-10-26",
      youtubeVideoId: "Orj1yl5ko_Q",
      description: "Stewarding the Truth\n1 Tim 3:14 - 16\nStreamed Live Jan 12, 2025",
    }),
    row({
      id: 130,
      title: "A Call to Demonstrate Grace, Philemon vv 17 - 25",
      syncedTitle: "A Call to Demonstrate Grace, Philemon vv 17 - 25",
      date: "2024-07-21",
      youtubeVideoId: "E_nZhCKkpJ8",
      description: "A Call to Demonstrate Grace\nPhilemon vv 17 - 25\nStreamed Live July 21, 2024",
    }),
    row({
      id: 234,
      title: "Living for Christ #12, I Thessalonians 4:13-18",
      syncedTitle: "Living for Christ #12, I Thessalonians 4:13-18",
      date: "2022-07-31",
      youtubeVideoId: "7-ByYBHh1WM",
    }),
    row({
      id: 274,
      title: "I Peter 3:18",
      syncedTitle: "I Peter 3:18",
      date: "2021-11-14",
      youtubeVideoId: "20mW7tQPqHA",
    }),
    row({
      id: 300,
      title: "End Times (Dispensation) October 18, 2020",
      syncedTitle: "End Times (Dispensation) October 18, 2020",
      date: "2020-10-18",
      youtubeVideoId: "RcRDtsoWExA",
    }),
    row({
      id: 299,
      title: "The Kingdom",
      syncedTitle: "The Kingdom",
      date: "2020-10-25",
      youtubeVideoId: "75h2ny6oyZc",
    }),
    row({
      id: 247,
      title: "Christ is Victorious!  Easter Sunday",
      syncedTitle: "Christ is Victorious!  Easter Sunday",
      date: "2022-04-17",
      youtubeVideoId: "qT6nbjxJ2Lk",
      description: "Streamed Live on April 17, 2022\n1 Corinthians 15:20-28",
    }),
    row({
      id: 109,
      title: "A Lesson in Faith (Matthew 1:18 - 25)",
      syncedTitle: "A Lesson in Faith (Matthew 1:18 - 25)",
      date: "2025-12-29",
      syncedDate: "2025-12-29",
      youtubeVideoId: "qhj5ERwBIDc",
      description: "Streamed Live December 29, 2025",
      kind: "livestream",
    }),
    row({
      id: 1,
      baserowId: 1,
      title: "The Power of Grace",
      date: "2023-03-12",
      youtubeVideoId: "hHq02y6JUbg",
      speaker: "Pastor Jonathan",
      series: "Grace Series",
    }),
  ];

  const current = backup.map((sermon) => ({ ...sermon, id: sermon.id }));
  current.find((sermon) => sermon.youtubeVideoId === "Orj1yl5ko_Q").title = "Sunday Worship (Part 1)";
  current.find((sermon) => sermon.youtubeVideoId === "Orj1yl5ko_Q").syncedTitle = "Sunday Worship (Part 1)";
  current.find((sermon) => sermon.youtubeVideoId === "E_nZhCKkpJ8").title = "Sunday Worship (Part 2)";
  current.find((sermon) => sermon.youtubeVideoId === "E_nZhCKkpJ8").syncedTitle = "Sunday Worship (Part 2)";
  current.find((sermon) => sermon.youtubeVideoId === "7-ByYBHh1WM").title = "Sunday Worship (Part 1)";
  current.find((sermon) => sermon.youtubeVideoId === "7-ByYBHh1WM").syncedTitle = "Sunday Worship (Part 1)";
  current.find((sermon) => sermon.youtubeVideoId === "20mW7tQPqHA").title = "Sunday Worship (Part 2)";
  current.find((sermon) => sermon.youtubeVideoId === "20mW7tQPqHA").syncedTitle = "Sunday Worship (Part 2)";
  current.find((sermon) => sermon.youtubeVideoId === "RcRDtsoWExA").title = "Sunday Worship (Part 1)";
  current.find((sermon) => sermon.youtubeVideoId === "RcRDtsoWExA").syncedTitle = "Sunday Worship (Part 1)";
  current.find((sermon) => sermon.youtubeVideoId === "RcRDtsoWExA").date = new Date("2020-10-25T12:00:00.000Z");
  current.find((sermon) => sermon.youtubeVideoId === "RcRDtsoWExA").syncedDate = new Date("2020-10-25T12:00:00.000Z");
  current.find((sermon) => sermon.youtubeVideoId === "75h2ny6oyZc").title = "Sunday Worship (Part 2)";
  current.find((sermon) => sermon.youtubeVideoId === "75h2ny6oyZc").syncedTitle = "Sunday Worship (Part 2)";
  current.find((sermon) => sermon.youtubeVideoId === "qT6nbjxJ2Lk").date = new Date("2022-04-19T12:00:00.000Z");
  current.find((sermon) => sermon.youtubeVideoId === "qT6nbjxJ2Lk").syncedDate = new Date("2022-04-19T12:00:00.000Z");
  current.find((sermon) => sermon.youtubeVideoId === "E_nZhCKkpJ8").date = new Date("2024-07-23T12:00:00.000Z");
  current.find((sermon) => sermon.youtubeVideoId === "E_nZhCKkpJ8").syncedDate = new Date("2024-07-23T12:00:00.000Z");

  const grace = current.find((sermon) => sermon.baserowId === 1);
  grace.youtubeVideoId = "graceDayVid1";
  grace.videoUrl = "https://www.youtube.com/watch?v=graceDayVid1";
  current.push(row({
    id: 400,
    title: "Sunday Worship (Part 1)",
    syncedTitle: "Sunday Worship (Part 1)",
    date: "2026-02-08",
    syncedDate: "2026-02-08",
    youtubeVideoId: "hHq02y6JUbg",
    source: "youtube",
    kind: "livestream",
  }));
  current.push(row({
    id: 16,
    title: "Sunday Worship",
    date: "2026-12-13",
    youtubeVideoId: "FYsphFLRe9I",
    kind: "upcoming",
    source: "youtube",
  }));

  const videos = [
    { youtubeVideoId: "RcRDtsoWExA", title: "End Times (Dispensation) October 18, 2020", description: "", publishedAt: "2020-10-25T16:00:00.000Z", actualStartTime: null },
    { youtubeVideoId: "qT6nbjxJ2Lk", title: "Christ is Victorious!  Easter Sunday", description: "Streamed Live on April 17, 2022", publishedAt: "2022-04-19T16:00:00.000Z", actualStartTime: null },
    { youtubeVideoId: "qhj5ERwBIDc", title: "A Lesson in Faith (Matthew 1:18 - 25)", description: "Streamed Live December 29, 2025", actualStartTime: "2025-12-29T16:00:00.000Z", publishedAt: "2025-12-30T16:00:00.000Z" },
    { youtubeVideoId: "hHq02y6JUbg", title: "KBC", description: "Worship", actualStartTime: "2026-02-08T16:00:00.000Z", publishedAt: "2026-02-08T16:00:00.000Z" },
  ];

  const { changes } = planSermonRepair({ current, backup, videos });
  const byVideo = new Map(changes.map((change) => [change.youtubeVideoId, change.fields]));

  assert.equal(byVideo.get("Orj1yl5ko_Q").title.to, "Stewarding the Truth, 1 Tim 3:14 - 16");
  assert.equal(byVideo.get("Orj1yl5ko_Q").syncedTitle.to, "Stewarding the Truth, 1 Tim 3:14 - 16");
  assert.equal(byVideo.get("Orj1yl5ko_Q").date, undefined);
  assert.equal(byVideo.get("E_nZhCKkpJ8").title.to, "A Call to Demonstrate Grace, Philemon vv 17 - 25");
  assert.equal(byVideo.get("E_nZhCKkpJ8").syncedTitle.to, "A Call to Demonstrate Grace, Philemon vv 17 - 25");
  assert.equal(byVideo.get("E_nZhCKkpJ8").date.to, "2024-07-21");
  assert.equal(byVideo.get("7-ByYBHh1WM").title.to, "Living for Christ #12, I Thessalonians 4:13-18");
  assert.equal(byVideo.get("7-ByYBHh1WM").date, undefined);
  assert.equal(byVideo.get("20mW7tQPqHA").title.to, "I Peter 3:18");
  assert.equal(byVideo.get("20mW7tQPqHA").syncedTitle.to, "I Peter 3:18");
  assert.equal(byVideo.get("20mW7tQPqHA").date, undefined);
  assert.equal(byVideo.get("75h2ny6oyZc").title.to, "The Kingdom");
  assert.equal(byVideo.get("75h2ny6oyZc").syncedTitle.to, "The Kingdom");
  assert.equal(byVideo.get("75h2ny6oyZc").date, undefined);
  assert.equal(byVideo.get("RcRDtsoWExA").title.to, "End Times (Dispensation) October 18, 2020");
  assert.equal(byVideo.get("RcRDtsoWExA").syncedTitle.to, "End Times (Dispensation) October 18, 2020");
  assert.equal(byVideo.get("RcRDtsoWExA").date.to, "2020-10-18");
  assert.equal(byVideo.get("RcRDtsoWExA").syncedDate.to, "2020-10-18");
  assert.equal(byVideo.get("qT6nbjxJ2Lk").date.to, "2022-04-17");
  assert.equal(byVideo.get("qT6nbjxJ2Lk").title, undefined);
  assert.equal(byVideo.has("qhj5ERwBIDc"), false);
  assert.equal(byVideo.get("hHq02y6JUbg").title.to, "Sunday Worship");
  assert.equal(byVideo.get("hHq02y6JUbg").syncedTitle.to, "Sunday Worship");
  assert.equal(byVideo.get("hHq02y6JUbg").date, undefined);
  assert.equal(byVideo.has("FYsphFLRe9I"), false);
  assert.equal(changes.some((change) => change.id === 1), false);

  const repaired = current.map((sermon) => {
    const change = changes.find((item) => item.id === sermon.id);
    if (!change) return sermon;
    const next = { ...sermon };
    if (change.fields.title) next.title = change.fields.title.to;
    if (change.fields.syncedTitle) next.syncedTitle = change.fields.syncedTitle.to;
    if (change.fields.date) next.date = new Date(`${change.fields.date.to}T12:00:00.000Z`);
    if (change.fields.syncedDate) next.syncedDate = new Date(`${change.fields.syncedDate.to}T12:00:00.000Z`);
    return next;
  });
  const again = planSermonRepair({ current: repaired, backup, videos });
  assert.equal(again.changes.length, 0);
});

test("parses a quoted backup csv without treating a part label as the source", () => {
  const csv = [
    "id,title,date,youtubeVideoId,description,baserowId,syncedTitle,syncedDate",
    "65,\"Stewarding the Truth, 1 Tim 3:14 - 16\",2025-10-26 12:00:00,Orj1yl5ko_Q,\"Stewarding the Truth",
    "Streamed Live Jan 12, 2025\",\"\",\"Stewarding the Truth, 1 Tim 3:14 - 16\",2025-10-26 12:00:00",
    "1,The Power of Grace,2023-03-12 12:00:00,hHq02y6JUbg,Worship,1,Sunday Worship,2026-02-08 12:00:00",
  ].join("\n");
  const backup = parseCsv(csv).map(backupRowToSermon);
  assert.equal(backup.length, 2);
  assert.equal(backup[0].title, "Stewarding the Truth, 1 Tim 3:14 - 16");
  assert.match(backup[0].description, /Jan 12, 2025/);
  assert.equal(backup[0].baserowId, null);
  assert.equal(backup[1].baserowId, 1);
  assert.equal(backup[1].youtubeVideoId, "hHq02y6JUbg");

  const current = [{
    id: 65,
    title: "Sunday Worship (Part 1)",
    syncedTitle: "Sunday Worship (Part 1)",
    description: backup[0].description,
    date: backup[0].date,
    syncedDate: backup[0].date,
    youtubeVideoId: "Orj1yl5ko_Q",
    baserowId: null,
    kind: "livestream",
  }];
  const { changes } = planSermonRepair({ current, backup });
  assert.equal(changes.length, 1);
  assert.equal(changes[0].fields.title.to, "Stewarding the Truth, 1 Tim 3:14 - 16");
  assert.equal(changes[0].fields.syncedTitle.to, "Stewarding the Truth, 1 Tim 3:14 - 16");
  assert.equal(changes[0].fields.date, undefined);
});

function row(overrides) {
  return {
    title: "Sunday Worship",
    syncedTitle: "Sunday Worship",
    speaker: "",
    description: "",
    scripture: null,
    series: null,
    videoUrl: overrides.youtubeVideoId ? `https://www.youtube.com/watch?v=${overrides.youtubeVideoId}` : null,
    youtubeVideoId: null,
    kind: "video",
    baserowId: null,
    source: overrides.baserowId ? "baserow" : "youtube",
    syncedDate: overrides.date ? new Date(`${overrides.date}T12:00:00.000Z`) : null,
    ...overrides,
    date: new Date(`${overrides.date}T12:00:00.000Z`),
  };
}
