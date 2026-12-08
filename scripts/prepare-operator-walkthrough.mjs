#!/usr/bin/env node

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const timestamp = new Date().toISOString();
const stamp = timestamp.replace(/[:.]/g, "-");

function readArg(name) {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

const outputDir = readArg("--output-dir") ?? "docs/evidence";
const strict = args.includes("--strict");

const defaults = {
  api: "http://localhost:4000",
  web: "http://localhost:3000",
  museum: "http://localhost:3001",
  admin: "http://localhost:3002"
};

const urls = {
  api: normalizeBaseUrl(readArg("--api-base-url") ?? process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? defaults.api),
  web: normalizeBaseUrl(readArg("--web-base-url") ?? process.env.WEB_BASE_URL ?? defaults.web),
  museum: normalizeBaseUrl(readArg("--museum-base-url") ?? process.env.MUSEUM_BASE_URL ?? defaults.museum),
  admin: normalizeBaseUrl(readArg("--admin-base-url") ?? process.env.ADMIN_BASE_URL ?? defaults.admin)
};

if (args.includes("--help") || args.includes("-h")) {
  console.log(`Wathiqa operator walkthrough prep

Usage:
  pnpm walkthrough:prep
  pnpm walkthrough:prep -- --strict

Options:
  --api-base-url       API base URL. Defaults to API_BASE_URL or localhost.
  --web-base-url       Public web base URL. Defaults to WEB_BASE_URL or localhost.
  --museum-base-url    Museum base URL. Defaults to MUSEUM_BASE_URL or localhost.
  --admin-base-url     Admin base URL. Defaults to ADMIN_BASE_URL or localhost.
  --output-dir         Evidence output directory. Defaults to docs/evidence.
  --strict             Exit non-zero if any live probe fails.`);
  process.exit(0);
}

const evidence = {
  generatedAt: timestamp,
  mode: strict ? "STRICT" : "PREP",
  status: "PASS",
  urls,
  checks: [],
  requiredMaterials: [
    "MOI-approved archive manifest or template manifest for rehearsal",
    "Sample decree PDF, ceremony photo, and ceremony video files",
    "SUPER_ADMIN, ADMIN, and APPROVER accounts or SSO test users",
    "Tablet plus three display routes or local browser windows",
    "MOI decision owner for duplicate/data-warning decisions"
  ],
  walkthroughSections: buildWalkthroughSections(),
  feedbackFields: [
    "Participant name and role",
    "Observed task outcome",
    "Issue severity",
    "Requested change",
    "Owner",
    "Decision",
    "Follow-up date"
  ]
};

try {
  console.log("Preparing MOI operator walkthrough pack");

  checkLocalMaterial("Admin operator guide", "docs/admin-operator-guide.md");
  checkLocalMaterial("Museum operations guide", "docs/museum-operations-guide.md");
  checkLocalMaterial("Troubleshooting guide", "docs/troubleshooting-guide.md");
  checkLocalMaterial("Archive manifest CSV template", "docs/templates/wathiqa-manifest-template.csv");
  checkLocalMaterial("Archive manifest JSON template", "docs/templates/wathiqa-manifest-template.json");
  checkLocalMaterial("Bulk media manifest template", "docs/templates/wathiqa-bulk-media-manifest-template.json");
  checkLocalMaterial("Walkthrough feedback template", "docs/templates/operator-walkthrough-feedback.md");

  await probeJson("API health", `${urls.api}/v1/health`);
  await probeJson("API deep health", `${urls.api}/v1/health/deep`);
  await probeJson("Admin auth provider", `${urls.api}/v1/admin/auth/provider`);

  await probePage("Public Arabic homepage", `${urls.web}/ar`);
  await probePage("Admin home", `${urls.admin}/ar`);
  await probePage("Admin ingestion", `${urls.admin}/ar/ingest`);
  await probePage("Admin records", `${urls.admin}/ar/records`);
  await probePage("Admin users", `${urls.admin}/ar/users`);
  await probePage("Admin monitoring", `${urls.admin}/ar/monitoring`);
  await probePage("Museum tablet console", `${urls.museum}/ar/console`);
  await probePage("Museum document display", `${urls.museum}/ar/display/document`);
  await probePage("Museum photo display", `${urls.museum}/ar/display/photo`);
  await probePage("Museum video display", `${urls.museum}/ar/display/video`);

  finalizeStatus();
  const output = writeEvidenceFiles();
  console.log("");
  console.log(`Walkthrough pack ready with status ${evidence.status}.`);
  console.log(`Markdown: ${output.markdown}`);
  console.log(`JSON: ${output.json}`);

  if (strict && evidence.status !== "PASS") {
    process.exit(1);
  }
} catch (error) {
  addCheck("Walkthrough prep failure", "FAIL", error instanceof Error ? error.message : String(error));
  finalizeStatus();
  const output = writeEvidenceFiles();
  console.error("");
  console.error("Walkthrough prep failed.");
  console.error(error instanceof Error ? error.message : error);
  console.error(`Partial Markdown: ${output.markdown}`);
  console.error(`Partial JSON: ${output.json}`);
  process.exit(1);
}

function checkLocalMaterial(label, relativePath) {
  const absolutePath = join(root, relativePath);
  if (!existsSync(absolutePath)) {
    addCheck(label, "FAIL", `${relativePath} is missing`);
    return;
  }
  addCheck(label, "PASS", relativePath);
}

async function probeJson(label, url) {
  try {
    const response = await request(url, { headers: { accept: "application/json" } });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`${response.status} ${text.slice(0, 160)}`);
    }
    JSON.parse(text || "{}");
    addCheck(label, "PASS", url);
  } catch (error) {
    addCheck(label, strict ? "FAIL" : "WARN", `${url} - ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function probePage(label, url) {
  try {
    const response = await request(url);
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`${response.status} ${text.slice(0, 160)}`);
    }
    if (!text.trim()) {
      throw new Error("empty response body");
    }
    addCheck(label, "PASS", `${url} (${text.length} bytes)`);
  } catch (error) {
    addCheck(label, strict ? "FAIL" : "WARN", `${url} - ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function request(url, options = {}) {
  return fetch(url, {
    ...options,
    signal: AbortSignal.timeout(options.timeoutMs ?? 8000)
  });
}

function addCheck(name, status, detail) {
  evidence.checks.push({
    name,
    status,
    detail,
    checkedAt: new Date().toISOString()
  });
}

function finalizeStatus() {
  if (evidence.checks.some((check) => check.status === "FAIL")) {
    evidence.status = "FAIL";
  } else if (evidence.checks.some((check) => check.status === "WARN")) {
    evidence.status = "READY_WITH_WARNINGS";
  } else {
    evidence.status = "PASS";
  }
}

function writeEvidenceFiles() {
  const directory = resolve(outputDir);
  mkdirSync(directory, { recursive: true });
  const jsonPath = join(directory, `operator-walkthrough-${stamp}.json`);
  const markdownPath = join(directory, `operator-walkthrough-${stamp}.md`);
  writeFileSync(jsonPath, JSON.stringify(evidence, null, 2), "utf8");
  writeFileSync(markdownPath, toMarkdown(), "utf8");
  return {
    json: jsonPath,
    markdown: markdownPath
  };
}

function toMarkdown() {
  return `# MOI Operator Walkthrough Pack

Generated at: ${evidence.generatedAt}

Mode: ${evidence.mode}

Status: ${evidence.status}

## URLs

| Surface | URL |
| --- | --- |
| API | ${escapeMarkdown(evidence.urls.api)} |
| Public web | ${escapeMarkdown(evidence.urls.web)} |
| Museum | ${escapeMarkdown(evidence.urls.museum)} |
| Admin | ${escapeMarkdown(evidence.urls.admin)} |

## Required Materials

${evidence.requiredMaterials.map((item) => `- [ ] ${escapeMarkdown(item)}`).join("\n")}

## Walkthrough Agenda

${evidence.walkthroughSections.map(sectionToMarkdown).join("\n\n")}

## Readiness Checks

| Check | Status | Detail |
| --- | --- | --- |
${evidence.checks.map((check) => `| ${escapeMarkdown(check.name)} | ${check.status} | ${escapeMarkdown(check.detail)} |`).join("\n")}

## Feedback Capture

Use \`docs/templates/operator-walkthrough-feedback.md\` during the session. Record every issue with severity, owner, and final decision before sign-off.
`;
}

function sectionToMarkdown(section) {
  return `### ${section.title}

Owner: ${section.owner}

Outcome: ${section.outcome}

${section.steps.map((step) => `- [ ] ${escapeMarkdown(step)}`).join("\n")}`;
}

function buildWalkthroughSections() {
  return [
    {
      title: "SUPER_ADMIN Account Management",
      owner: "MOI senior admin",
      outcome: "MOI confirms account creation, role assignment, password reset, deletion, and audit visibility.",
      steps: [
        "Open Admin > Users.",
        "Create one ADMIN account and one APPROVER account.",
        "Change the ADMIN account password.",
        "Update one account name or role.",
        "Delete a test account that is not the signed-in account.",
        "Open Admin > Monitoring and confirm account actions appear in audit export."
      ]
    },
    {
      title: "Archive Operator Ingestion",
      owner: "MOI archive operator",
      outcome: "Operator can validate, ingest, and understand failed/warning rows before committing.",
      steps: [
        "Open Admin > Ingestion.",
        "Load the MOI manifest or the template manifest.",
        "Run Validate only.",
        "Explain created, updated, failed, media linked, and warning totals.",
        "Resolve or approve warning rows.",
        "Commit the batch only after the archive owner approves the dry-run report."
      ]
    },
    {
      title: "Bulk Media Package Upload",
      owner: "MOI archive/media operator",
      outcome: "Operator can attach decree PDFs, ceremony photos, and ceremony videos in one controlled package.",
      steps: [
        "Prepare the bulk media manifest JSON.",
        "Select the PDF/photo/video files listed by fileName.",
        "Upload the media package.",
        "Review uploaded and failed rows.",
        "Open an affected record and confirm document, photo, and video status.",
        "Re-upload corrected files for any failed rows."
      ]
    },
    {
      title: "Approver Review And Publication",
      owner: "MOI approver",
      outcome: "Approver can verify, publish, withhold, and understand public visibility rules.",
      steps: [
        "Open Admin > Records.",
        "Filter to INGESTED or VERIFIED records.",
        "Review Arabic/English names, entity type, year, region, and media.",
        "Enter a clear action reason.",
        "Verify a record.",
        "Publish an approved record.",
        "Withhold a separate test record with a reason.",
        "Confirm published records appear publicly and withheld records do not."
      ]
    },
    {
      title: "Museum Tablet And Three Screens",
      owner: "Bahrain National Museum operations",
      outcome: "Museum operations can run the tablet search, display reveal, and idle attract mode without blank screens.",
      steps: [
        "Open the tablet console.",
        "Open screen 1 document, screen 2 photo, and screen 3 video routes.",
        "Confirm all screens show attract mode while idle.",
        "Search for a known published name on the tablet.",
        "Select the intended result.",
        "Confirm screen 1 shows decree/document, screen 2 photo, and screen 3 video or fallback panel.",
        "Reset or let the installation return to attract mode."
      ]
    },
    {
      title: "Evidence And Sign-Off",
      owner: "Delivery team and MOI decision owner",
      outcome: "The walkthrough ends with captured evidence, open issues, owners, and sign-off status.",
      steps: [
        "Run pnpm acceptance:capture against the selected environment.",
        "Export audit CSV after publication or test account actions.",
        "Capture photos of museum attract and reveal mode.",
        "Complete the feedback template.",
        "Assign owners for every open issue.",
        "Confirm whether the walkthrough is accepted, accepted with actions, or blocked."
      ]
    }
  ];
}

function normalizeBaseUrl(value) {
  return String(value ?? "").replace(/\/$/, "");
}

function escapeMarkdown(value) {
  return String(value ?? "-").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}
