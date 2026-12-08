import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Local runtime settings are intentionally kept out of source control. Deployed
// environments continue to take precedence through their injected variables.
config({ path: resolve(appRoot, ".env.local") });
config({ path: resolve(appRoot, ".env") });

const port = Number(process.env.API_PORT ?? 4000);
const host = process.env.API_HOST ?? "0.0.0.0";

const app = await buildApp();

try {
  await app.listen({ port, host });
  app.log.info({ port, host }, "Wathiqa API listening");
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
