const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateContact(input) {
  const website = String(input?.website || "").trim();
  if (website) return { ok: false, honeypot: true };

  const name = String(input?.name || "").trim();
  const email = String(input?.email || "").trim();
  const message = String(input?.message || "").trim();

  if (name.length < 1 || name.length > 100) {
    return { ok: false, error: "Please enter your name." };
  }
  if (!EMAIL.test(email) || email.length > 200) {
    return { ok: false, error: "Please enter a valid email." };
  }
  if (message.length < 1 || message.length > 4000) {
    return { ok: false, error: "Please enter a message." };
  }

  return { ok: true, name, email, message };
}

export function submissionIsLimited(recentCount, limit = 3) {
  return recentCount >= limit;
}
