# Kingdom Baptist Church Website (v2)

This is the Next.js application for Kingdom Baptist Church. 

**Recent Architecture Update:** We have migrated away from the external Baserow.io dependency. The application is now fully containerized and uses a local PostgreSQL database managed via Prisma ORM.

## 🏗️ Architecture

This project uses Docker Compose to orchestrate three services:
1. **`web`**: The Next.js frontend application.
2. **`db`**: A dedicated PostgreSQL 15 database.
3. **`studio`**: A visual, spreadsheet-like Admin UI (Prisma Studio) for managing database records.

---

## 🚀 Quick Start

### Prerequisites
You must have [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Docker Compose) installed on your machine.

### 1. Build and Run the Containers
Open your terminal in the root directory of this project and run:

```bash
docker-compose up --build -d
```
*Note: The `-d` flag runs the containers in the background.*

### 2. Access the Application
Once the containers are running, you can access the different services via your web browser:

* 🌐 **Public Website:** [http://localhost:3000](http://localhost:3000)
* 🛠️ **Admin Dashboard:** [http://localhost:5555](http://localhost:5555)

---

## 📝 Managing Data (Sermons & Events)

You do **not** need to write SQL to update the website. We have bundled Prisma Studio directly into the Docker environment.

1. Navigate to **http://localhost:5555**
2. Click on the `Sermon` or `ChurchEvent` model.
3. Click **"Add Record"** to create a new entry.
4. Fill out the fields exactly like a spreadsheet.
5. Click **"Save"** (the green button). 
6. Refresh the main website (`http://localhost:3000`), and your new data will appear instantly!

---

## 🛑 Stopping the Application

To gracefully stop the containers without losing your database data, run:

```bash
docker-compose down
```

*(Your PostgreSQL data is saved to a persistent Docker volume named `pgdata`. Even if you tear down the containers, your sermons and events will still be there the next time you run `docker-compose up`.)*

---

## Deploying on Vercel

Vercel builds this Next.js app directly (project `kingdom-baptist-v2`, Node.js 24). It does not run Docker Compose, and it does not have the local Postgres service.

`package-lock.json` has to download packages from `https://registry.npmjs.org`. If dependencies are installed on a machine whose npm registry is the Navy Artifactory proxy, npm rewrites the lockfile `resolved` URLs to `jfrog.nswc.navy.mil`. Vercel cannot reach that host, so `npm install` fails. Point those URLs back at the public registry before committing the lockfile, and do not commit an `.npmrc` that contains an auth token.

Sermons and upcoming events render even when no database is configured:

1. When `DATABASE_URL` is set, Prisma reads Postgres. That is the source of truth.
2. When `DATABASE_URL` is unset and the existing Baserow variables are present (`BASEROW_TOKEN`, `BASEROW_SERMONS_TABLE_ID`, `BASEROW_EVENTS_TABLE_ID`), the site reads Baserow instead.
3. When neither source is configured, the homepage and sermon archive still build and show an empty state.

The app only needs a normal Postgres connection string. It does not call a Neon, Vercel, or DigitalOcean SDK. Use Neon for this database: the church already has a Neon account on another project, the free database is large enough for sermons and events, and Neon's pooled connection fits Vercel's serverless functions. Leave the Open Backstage droplet alone so the church site is not tied to that server's uptime, disk, or backups.

`prisma generate` does not connect to a database. The build supplies a placeholder URL only for that command when `DATABASE_URL` is missing.

### Move sermons and events onto Postgres

Do these steps before setting `DATABASE_URL` on Vercel. Until that variable is saved, production keeps reading Baserow.

1. In the Neon console, create a project such as `kingdom-baptist` in a US East region. Copy the **direct** connection string and the **pooled** connection string. Both are ordinary `postgres://` URLs.
2. Push the schema with the direct string:

   ```bash
   DATABASE_URL="postgresql://…direct…" npx prisma db push
   ```

3. Copy the existing Baserow rows into Postgres. The Baserow values are already on the Vercel project; copy them into the shell for this one command and do not commit them.

   ```bash
   DATABASE_URL="postgresql://…direct…" \
   BASEROW_TOKEN="…" \
   BASEROW_SERMONS_TABLE_ID="…" \
   BASEROW_EVENTS_TABLE_ID="…" \
   npm run import:baserow
   ```

4. Create a YouTube Data API key (steps below), then backfill the channel. This adds every upload that has actually aired. Scheduled broadcasts stay hidden until they start. A Baserow row is linked to the YouTube upload from the same day when there is only one. Titles, speakers, dates, scripture, and descriptions that were imported or later edited by hand are left in place.

   ```bash
   DATABASE_URL="postgresql://…direct…" \
   YOUTUBE_API_KEY="…" \
   npm run sync:youtube
   ```

5. In Vercel, for Production and Preview, set:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon **pooled** connection string |
   | `YOUTUBE_API_KEY` | The API key from step 4 |
   | `CRON_SECRET` | A long random string, for example `openssl rand -base64 32` |
   | `YOUTUBE_CHANNEL_ID` | Optional. Defaults to `UCs8rpwo5aBkoxPLdz5qNjRg` (`@kingdomchurch9332`) |

6. Redeploy. A daily cron calls `/api/cron/youtube-sync` at 18:15 UTC. Vercel sends `Authorization: Bearer $CRON_SECRET` when that variable exists.

Without `YOUTUBE_API_KEY`, or when the YouTube API request fails, the sync reads the channel RSS feed and logs that it did. That feed only has the latest 15 videos, so it cannot backfill the channel. A partial list never unlinks, deletes, hides, or re-dates a sermon it did not see. Only a complete API listing may drop a video that is missing or aired on a different day.

A hand edit in Prisma Studio is kept. The sync stores the last text it wrote; if a column differs from that snapshot, the next sync does not overwrite it. New videos still get a title of "Sunday Worship" when YouTube only says "KBC".

Re-running `npm run sync:youtube` is safe on a database that already has rows:

- Upcoming or unscheduled broadcasts are marked `upcoming` and stay off the site until they have actually started. Their date then comes from the real start time.
- A Baserow row with no video, or with an `example.com` link, is attached to the single YouTube upload from that same Eastern date. The Baserow title, speaker, and series stay. If that day has more than one full video, the sync logs the ids and does not guess.
- A Baserow YouTube link whose video aired on a different day is dropped, and the same-day match is used instead.
- When one upload is clearly the service and the others are short, the short ones are marked `clip` and hidden. Two full-length uploads are labeled "Sunday Worship (Part 1)" and "Part 2" only when the saved YouTube title is generic ("KBC", "Kingdom", "Sunday Worship", and the like). A descriptive title is never renamed, and a part label is not saved as the source title.
- Dates prefer the livestream's actual start, then a date written in the title or description, then the previous Sunday when the text says "Sunday" or "Easter Sunday" and the upload landed a few days later, and only then the upload date.

If a sync labeled real titles as parts, restore them from the pre-sync backup:

```bash
DATABASE_URL="postgresql://…direct…" \
YOUTUBE_API_KEY="…" \
npm run repair:sermons -- ./backup-sermon.csv
```

The repair puts the backup title and source title back, recomputes dates with the rules above, and leaves Baserow merges, upcoming broadcasts, and the separate `hHq02y6JUbg` sermon in place. Running it again prints no further changes.

### YouTube Data API key

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project, or pick an existing one.
2. APIs & Services → Library → enable **YouTube Data API v3**.
3. APIs & Services → Credentials → Create credentials → **API key**.
4. Edit the key and restrict it to the YouTube Data API v3. Leave the application restriction unset, because Vercel changes server addresses. Do not use an HTTP referrer restriction.
5. Save the key as `YOUTUBE_API_KEY`. Do not commit it.

## 🔧 Troubleshooting (Corporate Network / Proxy Issues)

If you are building this image on a restrictive network (e.g., DoD/Navy networks with JFrog Artifactory), the `npm install` step inside the Docker container may fail with a `401 Unauthorized` or SSL error. 

**To fix this:**
1. Ensure your valid `.npmrc` file (containing your JFrog auth token) is copied into the root folder of this project before building. 
2. The `Dockerfile` is specifically configured to temporarily use this `.npmrc` file to bypass the proxy, and will securely delete it before finalizing the image.
