import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const directory = new URL("../var/railway-showcase/", import.meta.url);
const settings = JSON.parse(await readFile(new URL("private-settings.json", directory), "utf8"));
assert.equal(settings.project, "9444e790-e4d0-4bb8-be4b-cea3536159d3");
const expiresAt = Date.parse(settings.expiresAt);
assert.ok(Number.isFinite(expiresAt), "Showcase expiry is required.");
const reviewThrough = new Intl.DateTimeFormat("en-GB", {
  weekday: "long", day: "numeric", month: "long", year: "numeric",
  hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Bahrain"
}).format(new Date(expiresAt - 1));
const content = `DOCUMENTING NATIONAL RESILIENCE - CLIENT REVIEW

Start here: ${settings.urls.web}/showcase
Available through ${reviewThrough} Bahrain time.

MAIN WEBSITE
Arabic: ${settings.urls.web}/ar
English: ${settings.urls.web}/en
No sign-in required.

MUSEUM
Console: ${settings.urls.museum}/en/console
Three-screen preview: ${settings.urls.museum}/en
Browser sign-in username: ${settings.museumUser}
Browser sign-in password: ${settings.museumPassword}

Open the console and preview in two tabs. Search and choose a name in the
console, then switch to the preview. The middle display shows the book;
its arrows or touch swipe turn the pages. Reset returns to the slideshow.
The museum session is shared: one presenter should control it at a time.

Separate displays (optional):
Left document: ${settings.urls.museum}/en/display/document
Middle landscape book: ${settings.urls.museum}/en/display/photo?profile=chariot
Right video: ${settings.urls.museum}/en/display/video

ADMINISTRATION
${settings.urls.admin}/en
Email: ${settings.adminEmail}
Password: ${settings.adminPassword}

This is an isolated demonstration copy. Admin changes affect the showcase
only, not the source project. Internet access is required.
Keep these review credentials within the client review group.
`;
await writeFile(new URL("client-access.txt", directory), content, { mode: 0o600 });
console.log("Client links and demo credentials written to var/railway-showcase/client-access.txt.");
