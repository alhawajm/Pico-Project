import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

const root = process.cwd();
const script = process.argv[2];
const parallel = process.argv.includes("--parallel");

if (!script) {
  console.error("Usage: node scripts/run-workspaces.mjs <script> [--parallel]");
  process.exit(1);
}

const workspaces = [
  "packages/shared-types",
  "packages/search",
  "packages/i18n",
  "packages/ui-tokens",
  "packages/validation",
  "packages/api-client",
  "apps/api",
  "apps/web",
  "apps/museum",
  "apps/admin",
  "infra"
];

function readPackageJson(workspace) {
  const packagePath = join(root, workspace, "package.json");
  if (!existsSync(packagePath)) {
    return undefined;
  }

  return JSON.parse(readFileSync(packagePath, "utf8"));
}

function run(workspace, command) {
  return new Promise((resolvePromise, reject) => {
    const binPath = join(root, "node_modules", ".bin");
    const workspaceBinPath = join(root, workspace, "node_modules", ".bin");
    const env = {
      ...process.env,
      PATH: [workspaceBinPath, binPath, process.env.PATH ?? ""].join(delimiter)
    };

    const child = spawn(command, {
      cwd: resolve(root, workspace),
      env,
      shell: true,
      stdio: "inherit"
    });

    child.on("exit", (code) => {
      if (code === 0) {
        resolvePromise();
      } else {
        reject(new Error(`${workspace} ${script} failed with exit code ${code ?? "unknown"}`));
      }
    });
  });
}

const runnable = workspaces
  .map((workspace) => ({ workspace, pkg: readPackageJson(workspace) }))
  .filter(({ pkg }) => pkg?.scripts?.[script])
  .map(({ workspace, pkg }) => ({ workspace, command: pkg.scripts[script] }));

if (runnable.length === 0) {
  console.log(`No workspace scripts found for "${script}".`);
  process.exit(0);
}

try {
  if (parallel) {
    await Promise.all(runnable.map(({ workspace, command }) => run(workspace, command)));
  } else {
    for (const { workspace, command } of runnable) {
      console.log(`\n> ${workspace}: ${script}`);
      await run(workspace, command);
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
