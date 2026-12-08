import { churchCalendarDate } from "@/lib/youtube-metadata.mjs";

const globalForPrisma = globalThis as unknown as {
  prisma?: import("@prisma/client").PrismaClient;
};

export interface Sermon {
  id: number;
  Title: string;
  Date: string;
  Speaker: string;
  Video_URL: string;
  Scripture: string;
  Series: string;
  Kind: string;
}

export function sermonDetails(sermon: Sermon): string {
  const date = new Date(sermon.Date);
  const dateLabel = Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-US", { timeZone: "UTC" });
  return [dateLabel, sermon.Speaker, sermon.Scripture].filter(Boolean).join(" • ");
}

export interface ChurchEvent {
  id: number;
  "Event Name": string;
  Date: string;
  Description: string;
  "Signup Link": string;
}

type BaserowList<T> = { results?: T[] };

type BaserowSermon = {
  id: number;
  Title?: string;
  Date?: string;
  Speaker?: { value?: string } | string | null;
  Video_URL?: string | null;
  "Video URL"?: string | null;
  "YouTube URL"?: string | null;
  Scripture?: string | null;
  Series?: string | null;
};

type BaserowEvent = {
  id: number;
  "Event Name"?: string;
  Date?: string;
  Description?: string | null;
  "Signup Link"?: string | null;
};

function logDataError(context: string, error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown error";
  const safe = message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://[redacted]");
  console.error(`${context}: ${safe}`);
}

async function getPrisma() {
  if (!process.env.DATABASE_URL) return null;
  if (!globalForPrisma.prisma) {
    const { PrismaClient } = await import("@prisma/client");
    globalForPrisma.prisma = new PrismaClient();
  }
  return globalForPrisma.prisma;
}

function speakerName(speaker: BaserowSermon["Speaker"]): string {
  if (typeof speaker === "string") return speaker;
  if (speaker && typeof speaker.value === "string") return speaker.value;
  return "";
}

async function baserowRows<T>(tableId: string | undefined, orderBy: string): Promise<T[] | null> {
  const token = process.env.BASEROW_TOKEN;
  if (!token || !tableId) return null;

  const rows: T[] = [];
  let url: string | null = `https://api.baserow.io/api/database/rows/table/${encodeURIComponent(tableId)}/?user_field_names=true&size=200&order_by=${encodeURIComponent(orderBy)}`;

  for (let page = 0; url && page < 20; page += 1) {
    const response = await fetch(url, {
      headers: { Authorization: `Token ${token}` },
      cache: "no-store",
    });
    if (!response.ok) {
      console.error(`Baserow request failed with status ${response.status}`);
      return page === 0 ? [] : rows;
    }
    const data = (await response.json()) as BaserowList<T> & { next?: string | null };
    rows.push(...(data.results ?? []));
    url = data.next || null;
  }

  return rows;
}

async function sermonsFromDatabase(): Promise<Sermon[]> {
  const prisma = await getPrisma();
  if (!prisma) return [];

  const sermons = await prisma.sermon.findMany({
    where: {
      kind: { notIn: ["upcoming", "clip"] },
      date: { lte: churchCalendarDate(new Date()) ?? new Date() },
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });

  return sermons.map((sermon) => ({
      id: sermon.id,
      Title: sermon.title,
      Date: sermon.date.toISOString(),
      Speaker: sermon.speaker,
      Video_URL: sermon.videoUrl || "",
      Scripture: sermon.scripture || "",
      Series: sermon.series || "",
      Kind: sermon.kind || "video",
    }));
}

async function eventsFromDatabase(): Promise<ChurchEvent[]> {
  const prisma = await getPrisma();
  if (!prisma) return [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const events = await prisma.churchEvent.findMany({
    where: { date: { gte: today } },
    orderBy: { date: "asc" },
  });

  return events.map((event) => ({
    id: event.id,
    "Event Name": event.eventName,
    Date: event.date.toISOString(),
    Description: event.description,
    "Signup Link": event.signupLink || "",
  }));
}

export async function getSermons(): Promise<Sermon[]> {
  try {
    if (process.env.DATABASE_URL) return await sermonsFromDatabase();

    const rows = await baserowRows<BaserowSermon>(process.env.BASEROW_SERMONS_TABLE_ID, "-Date");
    if (!rows) return [];

    return rows.map((sermon) => ({
      id: sermon.id,
      Title: sermon.Title || "",
      Date: sermon.Date || "",
      Speaker: speakerName(sermon.Speaker),
      Video_URL: sermon.Video_URL || sermon["Video URL"] || sermon["YouTube URL"] || "",
      Scripture: sermon.Scripture || "",
      Series: sermon.Series || "",
      Kind: "video",
    }));
  } catch (error) {
    logDataError("Sermons are unavailable", error);
    return [];
  }
}

export async function getEvents(): Promise<ChurchEvent[]> {
  try {
    if (process.env.DATABASE_URL) return await eventsFromDatabase();

    const rows = await baserowRows<BaserowEvent>(process.env.BASEROW_EVENTS_TABLE_ID, "Date");
    if (!rows) return [];

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return rows
      .filter((event) => event.Date && new Date(event.Date) >= today)
      .map((event) => ({
        id: event.id,
        "Event Name": event["Event Name"] || "",
        Date: event.Date || "",
        Description: event.Description || "",
        "Signup Link": event["Signup Link"] || "",
      }));
  } catch (error) {
    logDataError("Events are unavailable", error);
    return [];
  }
}
