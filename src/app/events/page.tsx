import { ChurchEvent, getEvents } from "@/lib/baserow";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  let events: ChurchEvent[] = [];
  try {
    events = await getEvents();
  } catch (error) {
    console.error("Events are unavailable", error);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <section className="bg-blue-900 px-4 py-16 text-center text-white">
        <h1 className="mb-4 text-4xl font-bold">Upcoming Events</h1>
        <p className="mx-auto max-w-2xl text-blue-100">
          Gatherings beyond Sunday worship. Times below are the church calendar day.
        </p>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-12">
        {events.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <img src="/crown.svg" alt="" className="mx-auto mb-4 h-12 w-auto" />
            <h2 className="text-xl font-bold text-slate-900">Nothing else is on the calendar</h2>
            <p className="mt-3 text-slate-600">
              Sunday worship is at 10:30 AM, with Bible study at 9:30 AM. Wednesday study is at 6:30 PM.
              New events will show up here when they are added.
            </p>
            <Link href="/ministries" className="mt-6 inline-flex min-h-11 items-center font-semibold text-blue-700 hover:underline">
              Back to ministries
            </Link>
          </div>
        ) : (
          <ul className="space-y-4">
            {events.map((event) => (
              <li key={event.id} className="rounded-2xl border border-slate-200 bg-white p-6">
                <p className="text-sm font-bold uppercase tracking-wide text-blue-700">{eventDate(event.Date)}</p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">{event["Event Name"]}</h2>
                {event.Description ? <p className="mt-3 whitespace-pre-line text-slate-600">{event.Description}</p> : null}
                {event["Signup Link"] ? (
                  <a href={event["Signup Link"]} target="_blank" rel="noopener" className="mt-4 inline-flex min-h-11 items-center font-semibold text-blue-700 hover:underline">
                    Sign up
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function eventDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
