export const DEFAULT_CHANNEL_ID = "UCs8rpwo5aBkoxPLdz5qNjRg";

const API = "https://www.googleapis.com/youtube/v3";

export async function fetchChannelVideos({ apiKey, channelId = DEFAULT_CHANNEL_ID, onApiError = "throw" } = {}) {
  if (!apiKey) return rssListing(channelId, missingKeyNotice());

  try {
    const uploads = await uploadsPlaylistId(apiKey, channelId);
    const playlistIds = await listPlaylistVideoIds(apiKey, uploads);
    const liveIds = await searchBroadcastIds(apiKey, channelId);
    const ids = [...new Set([...playlistIds, ...liveIds])];
    const videos = await listVideoDetails(apiKey, ids);

    return {
      mode: "api",
      partial: false,
      channelId,
      videos,
      notice: null,
    };
  } catch (error) {
    if (onApiError !== "rss") throw error;
    return rssListing(channelId, failedApiNotice());
  }
}

export function missingKeyNotice() {
  return "YOUTUBE_API_KEY is not set, so only the latest 15 public videos were read. Sermons missing from that list were left unchanged.";
}

export function failedApiNotice() {
  return "YouTube API request failed, so only the latest 15 public videos were read. Sermons missing from that list were left unchanged.";
}

async function rssListing(channelId, notice) {
  return {
    mode: "rss",
    partial: true,
    channelId,
    videos: await fetchRssVideos(channelId),
    notice,
  };
}

export function parseRss(xml) {
  return xml
    .split("<entry>")
    .slice(1)
    .map((entry) => {
      const youtubeVideoId = tag(entry, "yt:videoId");
      if (!youtubeVideoId) return null;
      return {
        youtubeVideoId,
        title: decodeXml(tag(entry, "title")),
        description: decodeXml(tag(entry, "media:description")),
        publishedAt: tag(entry, "published"),
        videoUrl: `https://www.youtube.com/watch?v=${youtubeVideoId}`,
        kind: "video",
      };
    })
    .filter(Boolean);
}

async function fetchRssVideos(channelId) {
  const response = await fetch(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
    { headers: { accept: "application/atom+xml" } },
  );
  if (!response.ok) {
    throw new Error(`YouTube RSS returned ${response.status}`);
  }
  return parseRss(await response.text());
}

async function uploadsPlaylistId(apiKey, channelId) {
  const data = await youtubeGet("/channels", {
    key: apiKey,
    id: channelId,
    part: "contentDetails",
  });
  const uploads = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) {
    throw new Error(`YouTube did not return an uploads playlist for channel ${channelId}.`);
  }
  return uploads;
}

async function listPlaylistVideoIds(apiKey, playlistId) {
  const ids = [];
  let pageToken = "";
  do {
    const data = await youtubeGet("/playlistItems", {
      key: apiKey,
      playlistId,
      part: "contentDetails",
      maxResults: "50",
      pageToken,
    });
    for (const item of data.items || []) {
      const id = item.contentDetails?.videoId;
      if (id) ids.push(id);
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return ids;
}

async function searchBroadcastIds(apiKey, channelId) {
  const ids = [];
  for (const eventType of ["live", "upcoming"]) {
    let pageToken = "";
    do {
      const data = await youtubeGet("/search", {
        key: apiKey,
        channelId,
        part: "id",
        type: "video",
        eventType,
        maxResults: "50",
        pageToken,
      });
      for (const item of data.items || []) {
        const id = item.id?.videoId;
        if (id) ids.push(id);
      }
      pageToken = data.nextPageToken || "";
    } while (pageToken);
  }
  return ids;
}

async function listVideoDetails(apiKey, ids) {
  const videos = [];
  for (let index = 0; index < ids.length; index += 50) {
    const batch = ids.slice(index, index + 50);
    const data = await youtubeGet("/videos", {
      key: apiKey,
      id: batch.join(","),
      part: "snippet,contentDetails,liveStreamingDetails",
    });
    for (const item of data.items || []) {
      const live = item.liveStreamingDetails;
      videos.push({
        youtubeVideoId: item.id,
        title: item.snippet?.title || "",
        description: item.snippet?.description || "",
        publishedAt: item.snippet?.publishedAt || null,
        actualStartTime: live?.actualStartTime || null,
        scheduledStartTime: live?.scheduledStartTime || null,
        liveBroadcastContent: item.snippet?.liveBroadcastContent || "none",
        durationSeconds: parseIsoDuration(item.contentDetails?.duration),
        videoUrl: `https://www.youtube.com/watch?v=${item.id}`,
      });
    }
  }
  return videos;
}

async function youtubeGet(path, params) {
  const url = new URL(API + path);
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value);
  }
  const response = await fetch(url);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body?.error?.message || `YouTube API returned ${response.status}`;
    throw new Error(message);
  }
  return body;
}

function parseIsoDuration(value) {
  if (!value) return null;
  const match = String(value).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return null;
  return (Number(match[1] || 0) * 3600) + (Number(match[2] || 0) * 60) + Number(match[3] || 0);
}

function tag(entry, name) {
  const escaped = name.replace(":", "\\:");
  const match = entry.match(new RegExp(`<${escaped}>([\\s\\S]*?)</${escaped}>`));
  return match ? match[1].trim() : "";
}

function decodeXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'");
}
