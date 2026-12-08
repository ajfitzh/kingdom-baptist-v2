import assert from "node:assert/strict";
import test from "node:test";
import { failedApiNotice, fetchChannelVideos, missingKeyNotice } from "./youtube-fetch.mjs";
import { partialSyncNotice } from "./sync-youtube.mjs";

const RSS = `<?xml version="1.0"?>
<feed>
  <entry>
    <yt:videoId>latestVid001</yt:videoId>
    <title>KBC</title>
    <media:description>Worship</media:description>
    <published>2026-12-06T15:30:00+00:00</published>
  </entry>
</feed>`;

test("a missing key or a failed API request is a partial RSS listing", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const href = String(url);
    if (href.includes("googleapis.com")) {
      return new Response(JSON.stringify({ error: { message: "quotaExceeded" } }), { status: 403 });
    }
    if (href.includes("feeds/videos.xml")) return new Response(RSS);
    throw new Error(`unexpected ${href}`);
  };

  try {
    const missing = await fetchChannelVideos({ apiKey: "", channelId: "UCtestchannel" });
    assert.equal(missing.mode, "rss");
    assert.equal(missing.partial, true);
    assert.equal(missing.videos[0].youtubeVideoId, "latestVid001");
    assert.equal(partialSyncNotice(missing), missingKeyNotice());

    const failed = await fetchChannelVideos({ apiKey: "test-key", channelId: "UCtestchannel", onApiError: "rss" });
    assert.equal(failed.mode, "rss");
    assert.equal(failed.partial, true);
    assert.equal(failed.videos.length, 1);
    assert.equal(partialSyncNotice(failed), failedApiNotice());
    assert.equal(failed.notice.includes("test-key"), false);

    await assert.rejects(
      () => fetchChannelVideos({ apiKey: "test-key", channelId: "UCtestchannel" }),
      /quotaExceeded/,
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("the cron notice is empty once the API returns the whole channel", () => {
  assert.equal(partialSyncNotice({ mode: "api", partial: false, notice: null }), null);
  assert.equal(partialSyncNotice({ mode: "rss", partial: true, notice: missingKeyNotice() }), missingKeyNotice());
});
