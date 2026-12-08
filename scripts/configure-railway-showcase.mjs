import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const project = "9444e790-e4d0-4bb8-be4b-cea3536159d3";
const environment = "b50e4f5e-9823-4b2e-adf5-ecbe1ce022f1";
const cli = process.env.RAILWAY_CLI;
if (!cli || !existsSync(cli)) throw new Error("Set RAILWAY_CLI to the Railway executable.");
const directory = path.resolve("var/railway-showcase");
const statePath = path.join(directory, "private-settings.json");
mkdirSync(directory, { recursive: true });
const token = () => randomBytes(24).toString("hex");
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {
  project, environment, expiresAt: "2026-10-04T21:00:00Z", services: {}, urls: {}, volumes: {},
  postgresPassword: token(), authSecret: token(), mediaSecret: token(), museumToken: token(),
  adminEmail: "showcase@resilience.demo", adminPassword: randomBytes(15).toString("base64url"),
  museumUser: "review", museumPassword: randomBytes(12).toString("base64url")
};
if (state.project !== project || state.environment !== environment) throw new Error("Incorrect showcase state.");
const save = () => writeFileSync(statePath, JSON.stringify(state, null, 2), { mode: 0o600 });
function run(args, input) {
  try {
    const output = execFileSync(cli, args, { encoding: "utf8", input, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
    return JSON.parse(output.slice(output.indexOf("{")));
  } catch (error) {
    // Variable mutations contain secrets on stdin, never log their payload.
    let message = String(error.stdout || error.stderr || error.message);
    for (const [key, value] of Object.entries(state)) {
      if (/password|secret|token/i.test(key) && typeof value === "string") message = message.replaceAll(value, "[redacted]");
    }
    throw new Error(`Railway ${args[0]} failed: ${message.slice(0, 1800)}`);
  }
}
const status = run(["status", "--json"]);
if (status.id !== project) throw new Error("Refusing to change a project other than the isolated showcase.");
for (const { node } of status.services.edges) state.services[node.name] = node.id;
save();
for (const name of ["postgres", "api", "web", "museum", "admin"]) {
  if (!state.services[name]) {
    console.log(`Creating isolated service: ${name}`);
    const result = run(["add", "--service", name, "--json"]);
    state.services[name] = result.id ?? result.service?.id;
    if (!state.services[name]) throw new Error(`Service ID missing for ${name}`);
    save();
  }
}
for (const [name, mount] of [["postgres", "/var/lib/postgresql/data"], ["api", "/data"]]) {
  if (!state.volumes[name]) {
    const result = run(["volume", "--project", project, "--environment", environment, "--service", state.services[name], "add", "--mount-path", mount, "--json"]);
    state.volumes[name] = result;
    save();
  }
}
for (const [name, port] of [["web", "3000"], ["museum", "3001"], ["admin", "3002"]]) {
  if (!state.urls[name]) {
    const result = run(["domain", "--project", project, "--environment", environment, "--service", state.services[name], "--port", port, "--json"]);
    const domain = result.domain ?? result.domains?.[0]?.domain ?? result.domains?.[0];
    if (typeof domain !== "string") throw new Error(`Domain missing: ${JSON.stringify(result)}`);
    state.urls[name] = domain.startsWith("https://") ? domain : `https://${domain}`;
    save();
  }
}
function api(query, variables) {
  const result = run(["api", query, "--variables", "@-", "--compact"], JSON.stringify(variables));
  if (result.errors) throw new Error(JSON.stringify(result.errors));
  return result.data;
}
const common = { SHOWCASE_ENABLED: "1", SHOWCASE_EXPIRES_AT: state.expiresAt };
const database = `postgresql://showcase:${state.postgresPassword}@\${{postgres.RAILWAY_PRIVATE_DOMAIN}}:5432/showcase?schema=public`;
const variables = {
  postgres: { ...common, POSTGRES_USER: "showcase", POSTGRES_PASSWORD: state.postgresPassword, POSTGRES_DB: "showcase", PGDATA: "/var/lib/postgresql/data/pgdata" },
  api: {
    ...common, APP_NAME: "api", API_HOST: "::", API_PORT: "4000", PORT: "4000", NODE_ENV: "production",
    DATABASE_URL: database, DIRECT_DATABASE_URL: database, MEDIA_STORAGE_ROOT: "/data/media",
    API_PUBLIC_BASE_URL: state.urls.web, CORS_ALLOWED_ORIGINS: Object.values(state.urls).join(","),
    ADMIN_AUTH_SECRET: state.authSecret, MEDIA_URL_SIGNING_SECRET: state.mediaSecret, MUSEUM_CONTROL_TOKEN: state.museumToken,
    ADMIN_AUTH_PROVIDER: "local", ADMIN_BOOTSTRAP_EMAIL: state.adminEmail, ADMIN_BOOTSTRAP_PASSWORD: state.adminPassword,
    ADMIN_BOOTSTRAP_NAME: "Showcase Admin", ADMIN_BOOTSTRAP_ROLE: "SUPER_ADMIN", WATHIQA_INCLUDE_DEMO_DATA: "0",
    MEDIA_MALWARE_SCAN_MODE: "required", MEDIA_UPLOAD_MAX_BYTES: "26214400", MEDIA_MAX_DOCUMENT_BYTES: "26214400",
    MEDIA_MAX_PHOTO_BYTES: "26214400", MEDIA_MAX_VIDEO_BYTES: "26214400", NODE_OPTIONS: "--max-old-space-size=512", LOG_LEVEL: "warn"
  }
};
for (const name of ["web", "museum", "admin"]) variables[name] = {
  ...common, APP_NAME: name, NODE_ENV: "production", API_BASE_URL: "http://${{api.RAILWAY_PRIVATE_DOMAIN}}:4000",
  PORT: String({ web: 3000, museum: 3001, admin: 3002 }[name]),
  NEXT_PUBLIC_API_BASE_URL: "", NEXT_PUBLIC_WEB_BASE_URL: state.urls.web, NEXT_PUBLIC_MUSEUM_BASE_URL: state.urls.museum,
  SHOWCASE_ADMIN_URL: state.urls.admin, NODE_OPTIONS: "--max-old-space-size=512",
  ...(name === "museum" ? { MUSEUM_CONTROL_TOKEN: state.museumToken, SHOWCASE_USER: state.museumUser, SHOWCASE_PASSWORD: state.museumPassword } : {})
};
for (const [name, serviceId] of Object.entries(state.services)) {
  if (!(name in variables)) throw new Error(`Unexpected showcase service ${name}`);
  api("mutation($input: VariableCollectionUpsertInput!) { variableCollectionUpsert(input: $input) }", {
    input: { projectId: project, environmentId: environment, serviceId, variables: variables[name], skipDeploys: true }
  });
  api("mutation($id: String!, $environment: String!, $input: ServiceInstanceUpdateInput!) { serviceInstanceUpdate(serviceId: $id, environmentId: $environment, input: $input) }", {
    id: serviceId, environment,
    input: {
      dockerfilePath: name === "postgres" ? "infra/railway/Dockerfile.postgres" : "infra/railway/Dockerfile",
      restartPolicyType: "NEVER", numReplicas: 1,
      ...(name !== "postgres" ? { healthcheckPath: name === "api" ? "/v1/health" : name === "museum" ? "/healthz" : "/en", healthcheckTimeout: 300 } : {})
    }
  });
  api("mutation($input: ServiceInstanceLimitsUpdateInput!) { serviceInstanceLimitsUpdate(input: $input) }", {
    input: { environmentId: environment, serviceId, memoryGB: name === "api" ? 2 : name === "postgres" ? 0.5 : 0.75, vCPUs: 1 }
  });
  console.log(`Configured ${name}; Sunday expiry enabled.`);
}
console.log(JSON.stringify({ project, urls: state.urls, expiresAt: state.expiresAt, credentialsFile: statePath }, null, 2));
