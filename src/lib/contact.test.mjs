import assert from "node:assert/strict";
import test from "node:test";
import { submissionIsLimited, validateContact } from "./contact.mjs";

test("contact validation accepts a normal note and ignores a honeypot", () => {
  const valid = validateContact({
    name: "Ada",
    email: "ada@example.com",
    message: "We hope to visit Sunday.",
    website: "",
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.name, "Ada");

  const bot = validateContact({
    name: "Ada",
    email: "ada@example.com",
    message: "Hello",
    website: "https://spam.example",
  });
  assert.equal(bot.ok, false);
  assert.equal(bot.honeypot, true);
  assert.equal(validateContact({ name: "", email: "ada@example.com", message: "Hi" }).ok, false);
  assert.equal(submissionIsLimited(2), false);
  assert.equal(submissionIsLimited(3), true);
});
