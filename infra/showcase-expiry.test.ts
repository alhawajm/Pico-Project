import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

const shell = process.platform === "win32" ? "C:/Program Files/Git/bin/bash.exe" : "/bin/sh";
const script = "infra/railway/until-sunday.sh";
describe.skipIf(!existsSync(shell))("showcase expiry", () => {
  it("does not start a service after the review window", () => {
    const output = execFileSync(shell, [script, "sh", "-c", "echo SERVICE_STARTED"], {
      env: { ...process.env, SHOWCASE_EXPIRES_AT: "2020-01-01T00:00:00Z" }, encoding: "utf8"
    });
    expect(output).toContain("review window has ended");
    expect(output).not.toContain("SERVICE_STARTED");
  }, 60_000);
  it("runs a service before expiry", () => {
    const output = execFileSync(shell, [script, "sh", "-c", "echo SERVICE_STARTED"], {
      env: { ...process.env, SHOWCASE_EXPIRES_AT: new Date(Date.now() + 60_000).toISOString() }, encoding: "utf8"
    });
    expect(output).toContain("SERVICE_STARTED");
  });
  it("stops an active service at expiry and exits successfully", () => {
    const started = Date.now();
    execFileSync(shell, [script, "sh", "-c", "sleep 20"], {
      env: { ...process.env, SHOWCASE_EXPIRES_AT: new Date(Date.now() + 3000).toISOString() }, timeout: 12_000
    });
    expect(Date.now() - started).toBeLessThan(12_000);
  });
});
