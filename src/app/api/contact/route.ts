import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { submissionIsLimited, validateContact } from "@/lib/contact.mjs";

export const dynamic = "force-dynamic";

const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 3;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Please send a message." }, { status: 400 });
  }

  const parsed = validateContact(payload);
  if (!parsed.ok) {
    if (parsed.honeypot) return Response.json({ ok: true });
    return Response.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  if (!process.env.DATABASE_URL) {
    return Response.json({
      ok: false,
      error: "The message box is not connected yet. Please call (540) 368-8050 or email info@kingdombaptist.com.",
    }, { status: 503 });
  }

  const ipHash = hashAddress(request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "");
  const prisma = new PrismaClient();
  try {
    const since = new Date(Date.now() - WINDOW_MS);
    const recent = await prisma.contactSubmission.count({
      where: {
        createdAt: { gte: since },
        OR: [{ email: parsed.email }, ...(ipHash ? [{ ipHash }] : [])],
      },
    });
    if (submissionIsLimited(recent, LIMIT)) {
      return Response.json({ ok: false, error: "Please wait a few minutes before sending another message." }, { status: 429 });
    }

    await prisma.contactSubmission.create({
      data: {
        name: String(parsed.name),
        email: String(parsed.email),
        message: String(parsed.message),
        ipHash,
      },
    });
  } catch (error) {
    console.error("Contact form save failed", error instanceof Error ? error.message : error);
    return Response.json({
      ok: false,
      error: "We could not save that message. Please call (540) 368-8050.",
    }, { status: 503 });
  } finally {
    await prisma.$disconnect();
  }

  await notifyOffice({
    name: String(parsed.name),
    email: String(parsed.email),
    message: String(parsed.message),
  });
  return Response.json({ ok: true });
}

async function notifyOffice(message: { name: string; email: string; message: string }) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_NOTIFY_EMAIL;
  if (!apiKey || !to) return;

  const from = process.env.CONTACT_FROM_EMAIL || "Kingdom Baptist Church <notifications@kingdombaptistchurch.com>";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: message.email,
        subject: `New message from ${message.name}`,
        text: `${message.name} <${message.email}>\n\n${message.message}`,
      }),
    });
    if (!response.ok) {
      console.error(`Contact notification was not sent (${response.status}). The message is still saved.`);
    }
  } catch (error) {
    console.error("Contact notification failed", error instanceof Error ? error.message : error);
  }
}

function hashAddress(value: string) {
  const address = value.split(",")[0]?.trim();
  if (!address) return null;
  return createHash("sha256").update(address).digest("hex");
}
