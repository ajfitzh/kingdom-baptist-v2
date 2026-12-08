"use client";

import { FormEvent, useState } from "react";

export default function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setStatus("sending");
    setError("");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setStatus("error");
        setError(body.error || "We could not send that message. Please call the church office.");
        return;
      }
      form.reset();
      setStatus("sent");
    } catch {
      setStatus("error");
      setError("We could not send that message. Please call the church office.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="relative space-y-4">
      <div className="absolute -left-[9999px] h-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="connect-name" className="mb-1 block text-sm font-bold text-slate-700">Name</label>
        <input id="connect-name" name="name" type="text" required maxLength={100} className="min-h-11 w-full rounded-lg border border-slate-300 p-3 outline-none focus:ring-2 focus:ring-blue-500" placeholder="Your name" />
      </div>
      <div>
        <label htmlFor="connect-email" className="mb-1 block text-sm font-bold text-slate-700">Email</label>
        <input id="connect-email" name="email" type="email" required maxLength={200} className="min-h-11 w-full rounded-lg border border-slate-300 p-3 outline-none focus:ring-2 focus:ring-blue-500" placeholder="you@example.com" />
      </div>
      <div>
        <label htmlFor="connect-message" className="mb-1 block text-sm font-bold text-slate-700">Message</label>
        <textarea id="connect-message" name="message" required rows={4} maxLength={4000} className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:ring-2 focus:ring-blue-500" placeholder="I'm planning to visit this Sunday..." />
      </div>
      <button type="submit" disabled={status === "sending"} className="min-h-11 w-full rounded-lg bg-blue-600 py-3 font-bold text-white transition hover:bg-blue-700 disabled:opacity-60">
        {status === "sending" ? "Sending..." : "Send Message"}
      </button>
      {status === "sent" ? (
        <p className="text-center text-sm text-blue-800">Thank you. Your message is saved for the church office.</p>
      ) : null}
      {status === "error" ? <p className="text-center text-sm text-red-700">{error}</p> : null}
    </form>
  );
}
