#!/usr/bin/env node

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const scanRoots = ["apps", "packages"];
const textExtensions = new Set([".css", ".ts", ".tsx", ".js", ".mjs", ".json"]);
const ignoredDirectories = new Set([".next", "dist", "node_modules", "coverage", ".turbo"]);

const officialReds = ["#CE1126", "#DA291C"];

const forbiddenHexes = new Map([
  ["#9e0c1c", "old deep red"],
  ["#6e0a14", "old maroon"],
  ["#3d0509", "old dark maroon"],
  ["#130a0c", "near-black red"],
  ["#120a0c", "near-black red"],
  ["#080306", "red-tinted near-black"],
  ["#b91c1c", "non-brand dark red"],
  ["#4a050a", "Qatar-style dark red"],
  ["#2b0005", "near-black maroon"]
]);

const forbiddenRgbTuples = [
  { pattern: rgbPattern(40, 5, 11), label: "old dark red overlay" },
  { pattern: rgbPattern(55, 8, 16), label: "old dark red overlay" },
  { pattern: rgbPattern(38, 5, 10), label: "old dark red overlay" },
  { pattern: rgbPattern(58, 4, 8), label: "old red shadow" },
  { pattern: rgbPattern(36, 4, 8), label: "old red shadow" },
  { pattern: rgbPattern(61, 5, 9), label: "old maroon overlay" },
  { pattern: rgbPattern(158, 12, 28), label: "old deep red overlay" },
  { pattern: rgbPattern(21, 10, 12), label: "near-black red panel" },
  { pattern: rgbPattern(26, 13, 16), label: "near-black red panel" },
  { pattern: rgbPattern(8, 5, 8), label: "red-tinted near-black" },
  { pattern: rgbPattern(185, 28, 28), label: "non-brand dark red" }
];

const findings = [];

for (const scanRoot of scanRoots) {
  walk(join(root, scanRoot));
}

if (findings.length > 0) {
  console.error("Bahrain brand color check failed.");
  console.error(`Allowed red values are ${officialReds.join(" and ")}. Avoid maroon, burgundy, Qatar-style dark red, and red-tinted near-black values.\n`);
  for (const finding of findings) {
    console.error(`${finding.file}:${finding.line}: ${finding.reason}`);
    console.error(`  ${finding.text.trim()}`);
  }
  process.exit(1);
}

console.log(`Bahrain brand color check passed. Official reds: ${officialReds.join(", ")}.`);

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        walk(join(directory, entry.name));
      }
      continue;
    }

    if (!entry.isFile() || !textExtensions.has(extensionOf(entry.name))) {
      continue;
    }

    checkFile(join(directory, entry.name));
  }
}

function checkFile(filePath) {
  const file = relative(root, filePath).replace(/\\/g, "/");
  const content = readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, index) => {
    const lowerLine = line.toLocaleLowerCase("en");
    for (const [hex, label] of forbiddenHexes.entries()) {
      if (lowerLine.includes(hex)) {
        findings.push({
          file,
          line: index + 1,
          reason: `${label} ${hex.toUpperCase()} is not allowed for this Bahrain project`,
          text: line
        });
      }
    }

    for (const forbidden of forbiddenRgbTuples) {
      if (forbidden.pattern.test(line)) {
        findings.push({
          file,
          line: index + 1,
          reason: `${forbidden.label} is not allowed for this Bahrain project`,
          text: line
        });
      }
    }
  });
}

function rgbPattern(red, green, blue) {
  return new RegExp(`rgba?\\(\\s*${red}\\s*,\\s*${green}\\s*,\\s*${blue}\\s*(?:,|\\))`, "i");
}

function extensionOf(fileName) {
  const dotIndex = fileName.lastIndexOf(".");
  return dotIndex === -1 ? "" : fileName.slice(dotIndex);
}
