-- Apply with the direct Neon URL:
--   DATABASE_URL="postgresql://…direct…" npx prisma db push
-- or run this statement on the church database.

CREATE TABLE IF NOT EXISTS "ContactSubmission" (
  "id" SERIAL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "ipHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "ContactSubmission_email_createdAt_idx"
  ON "ContactSubmission" ("email", "createdAt");
