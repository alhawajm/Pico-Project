import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout } from "node:timers/promises";

const expiresAt = process.argv[2];
assert.ok(expiresAt && Number.isFinite(Date.parse(expiresAt)) && Date.parse(expiresAt) > Date.now(),
  "Pass the explicitly approved future expiry in ISO format.");
const statePath = new URL("../var/railway-showcase/private-settings.json", import.meta.url);
const state = JSON.parse(await readFile(statePath, "utf8"));
assert.equal(state.project, "9444e790-e4d0-4bb8-be4b-cea3536159d3");
assert.equal(state.environment, "b50e4f5e-9823-4b2e-adf5-ecbe1ce022f1");
const cli = process.env.RAILWAY_CLI ?? path.join(process.env.LOCALAPPDATA,
  "npm-cache/_npx/79fa66f96c8fdacf/node_modules/@railway/cli/bin/railway.exe");
function run(args, input) {
  return execFileSync(cli, args, { encoding: "utf8", input, windowsHide: true, timeout: 120_000,
    maxBuffer: 8 * 1024 * 1024 });
}
const status = JSON.parse(run(["status", "--json"]));
assert.equal(status.id, state.project, "Linked project must be the isolated showcase.");
const services = ["postgres", "api", "web", "museum", "admin"];
for (const name of services) {
  assert.ok(status.services.edges.some(({ node }) => node.name === name && node.id === state.services[name]),
    `Service mismatch: ${name}`);
}
for (const name of services) {
  const result = JSON.parse(run(["api",
    "mutation($input: VariableCollectionUpsertInput!) { variableCollectionUpsert(input: $input) }",
    "--variables", "@-", "--compact"], JSON.stringify({ input: {
    projectId: state.project, environmentId: state.environment, serviceId: state.services[name],
    variables: { SHOWCASE_EXPIRES_AT: expiresAt,
      ...(name === "postgres" ? { RAILWAY_DOCKERFILE_PATH: "infra/railway/Dockerfile.postgres" } : {})
    }, skipDeploys: true
  } })));
  assert.ok(!result.errors && result.data?.variableCollectionUpsert, `Expiry update failed for ${name}`);
  console.log(`Updated ${name} expiry to ${expiresAt}`);
}
state.expiresAt = expiresAt;
await writeFile(statePath, JSON.stringify(state, null, 2), { mode: 0o600 });
for (const name of services) {
  if (name === "api") {
    const deadline = Date.now() + 10 * 60_000;
    while (true) {
      const database = JSON.parse(run(["service", "list", "--json"]))
        .find((service) => service.id === state.services.postgres);
      assert.ok(database, "Database service missing.");
      const deployment = database.latestDeployment;
      assert.ok(!["FAILED", "CRASHED"].includes(deployment?.status),
        "Database restart failed. Check its build logs before starting the archive service.");
      if (deployment?.status === "SUCCESS" && database.replicas.running > 0 && !database.deploymentStopped) break;
      assert.ok(Date.now() < deadline, "Database startup timed out.");
      console.log("Waiting for the database before starting the archive service.");
      await setTimeout(5_000);
    }
  }
  console.log(`Restarting existing ${name} deployment; data volumes retained.`);
  console.log(run(["service", "redeploy", "--project", state.project, "--environment", state.environment,
    "--service", state.services[name], "--yes", "--json"]).trim());
}
