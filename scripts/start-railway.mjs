import { spawn } from "node:child_process";

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: process.cwd(),
      env: process.env,
      stdio: "inherit"
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} exited with ${code}`));
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function bootstrapDatabase() {
  if (!process.env.DATABASE_URL) {
    console.warn("Skipping database bootstrap because DATABASE_URL is not set.");
    return;
  }

  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      console.log(`Running database bootstrap attempt ${attempt}.`);
      await run("pnpm", ["--filter", "@amahlink/web", "prisma", "migrate", "deploy"]);
      await run("pnpm", ["seed:admin"]);
      console.log("Database bootstrap complete.");
      return;
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      if (attempt === 20) {
        console.error("Database bootstrap failed after 20 attempts.");
        return;
      }
      await sleep(15_000);
    }
  }
}

const server = spawn(process.execPath, ["apps/web/.next/standalone/apps/web/server.js"], {
  cwd: process.cwd(),
  env: { ...process.env, HOSTNAME: "0.0.0.0" },
  stdio: "inherit"
});

server.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.kill(signal);
  });
}

setTimeout(() => {
  void bootstrapDatabase();
}, 2_000);
