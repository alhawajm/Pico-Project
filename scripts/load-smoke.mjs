#!/usr/bin/env node

import { performance } from "node:perf_hooks";

const baseUrl = (process.env.LOAD_TEST_API_BASE_URL ?? process.env.API_BASE_URL ?? "http://localhost:4000").replace(/\/$/, "");
const concurrency = positiveInteger(process.env.LOAD_TEST_CONCURRENCY, 20);
const durationSeconds = positiveInteger(process.env.LOAD_TEST_DURATION_SECONDS, 10);
const targetRequestsPerSecond = positiveInteger(process.env.LOAD_TEST_REQUESTS_PER_SECOND, 8);
const maximumP95Ms = positiveInteger(process.env.LOAD_TEST_MAX_P95_MS, 750);
const maximumErrorRate = Number(process.env.LOAD_TEST_MAX_ERROR_RATE ?? 0.01);
const publishedRecordId = await resolvePublishedRecordId();
const paths = [
  "/v1/health",
  "/v1/search?q=Al&type=ALL&locale=en",
  ...(publishedRecordId ? [`/v1/records/${encodeURIComponent(publishedRecordId)}`] : []),
  "/v1/museum/session"
];

const deadline = performance.now() + durationSeconds * 1000;
const timings = [];
let failures = 0;
let throttled = 0;
let requests = 0;

await Promise.all(Array.from({ length: concurrency }, (_, worker) => runWorker(worker)));

timings.sort((left, right) => left - right);
const errorRate = requests ? failures / requests : 1;
const summary = {
  baseUrl,
  publishedRecordId,
  concurrency,
  durationSeconds,
  targetRequestsPerSecond,
  requests,
  failures,
  throttled,
  errorRate: Number(errorRate.toFixed(4)),
  requestsPerSecond: Number((requests / durationSeconds).toFixed(1)),
  p50Ms: percentile(timings, 0.5),
  p95Ms: percentile(timings, 0.95),
  p99Ms: percentile(timings, 0.99)
};

console.log(JSON.stringify(summary, null, 2));

if (requests === 0 || summary.p95Ms > maximumP95Ms || errorRate > maximumErrorRate) {
  console.error(`Load smoke failed: p95 must be <= ${maximumP95Ms}ms and error rate <= ${maximumErrorRate}.`);
  process.exit(1);
}

async function runWorker(worker) {
  const intervalMs = (1000 * concurrency) / targetRequestsPerSecond;
  await delay((worker * 1000) / targetRequestsPerSecond);
  let index = worker;
  while (performance.now() < deadline) {
    const started = performance.now();
    try {
      const response = await fetch(`${baseUrl}${paths[index % paths.length]}`, { headers: { accept: "application/json" } });
      if (!response.ok) {
        failures += 1;
        if (response.status === 429) throttled += 1;
      }
      await response.arrayBuffer();
    } catch {
      failures += 1;
    } finally {
      requests += 1;
      timings.push(performance.now() - started);
      index += 1;
    }
    const elapsed = performance.now() - started;
    if (elapsed < intervalMs) await delay(intervalMs - elapsed);
  }
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function resolvePublishedRecordId() {
  try {
    const response = await fetch(`${baseUrl}/v1/search?q=&type=ALL&locale=en&all=true&limit=1`, {
      headers: { accept: "application/json" }
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const recordId = payload?.data?.[0]?.recordId;
    return typeof recordId === "string" && recordId ? recordId : null;
  } catch {
    return null;
  }
}

function percentile(values, ratio) {
  if (!values.length) return 0;
  return Number(values[Math.min(values.length - 1, Math.ceil(values.length * ratio) - 1)].toFixed(1));
}

function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
