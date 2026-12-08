const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

const baseUrl = (option("--base-url") ?? process.env.MUSEUM_BASE_URL ?? "http://localhost:3001").replace(/\/$/, "");
const locale = option("--locale") === "en" ? "en" : "ar";
const allowOffline = args.includes("--allow-offline");
const routes = [
  `/${locale}/console`,
  `/${locale}/display/document`,
  `/${locale}/display/photo`,
  `/${locale}/display/video`
];

let failed = false;
let offlineCount = 0;
for (const route of routes) {
  try {
    const response = await fetch(`${baseUrl}${route}`, { redirect: "manual" });
    const okay = response.status >= 200 && response.status < 400;
    console.log(`${okay ? "PASS" : "FAIL"} ${response.status} ${route}`);
    failed ||= !okay;
  } catch (error) {
    console.log(`FAIL --- ${route} (${error instanceof Error ? error.message : "unreachable"})`);
    failed = true;
  }
}

try {
  const response = await fetch(`${baseUrl}/api/museum/displays`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  const displays = payload?.data?.displays ?? [];
  const displayNames = {
    document: "Screen 1 - Document",
    photo: "Screen 2 - Book",
    video: "Screen 3 - Video"
  };

  for (const screen of ["document", "photo", "video"]) {
    const display = displays.find((item) => item.screen === screen);
    const online = display?.online === true;
    console.log(`${online ? "ONLINE" : "OFFLINE"} ${displayNames[screen]}`);
    if (!online) offlineCount += 1;
    if (!online && !allowOffline) failed = true;
  }
} catch (error) {
  console.log(`FAIL display health (${error instanceof Error ? error.message : "unavailable"})`);
  if (!allowOffline) failed = true;
}

if (failed) {
  console.error("Museum showcase check failed.");
  process.exitCode = 1;
} else {
  console.log(allowOffline && offlineCount > 0
    ? "Museum routes are reachable; offline displays were allowed for this check."
    : "Museum showcase is ready: console reachable and all three display roles are online.");
}
