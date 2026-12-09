import { spawn } from "node:child_process";
import path from "node:path";

const port = process.env.PORT || "3001";
const host = process.env.HOST || "0.0.0.0";

console.log(`[DockCheck] Starting Next.js web server on http://${host}:${port} + cron alert worker...`);

const nextBin = path.resolve("node_modules/next/dist/bin/next");
const tsxBin = path.resolve("node_modules/tsx/dist/cli.mjs");

const web = spawn(process.execPath, [nextBin, "start", "-H", host, "-p", port], {
  stdio: "inherit",
  env: { ...process.env, PORT: port },
});

const worker = spawn(process.execPath, [tsxBin, "src/worker/index.ts"], {
  stdio: "inherit",
  env: { ...process.env },
});

function shutdown(signal) {
  console.log(`[DockCheck] Received ${signal}, shutting down...`);
  web.kill(signal);
  worker.kill(signal);
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

web.on("exit", (code) => {
  console.error(`[DockCheck] Web server exited with code ${code}`);
  worker.kill("SIGTERM");
  process.exit(code ?? 1);
});

worker.on("exit", (code) => {
  console.error(`[DockCheck] Worker exited with code ${code} (web stays online)`);
});
