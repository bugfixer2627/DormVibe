import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";

const web = fileURLToPath(new URL("../", import.meta.url));
const artifactDir = process.env.DORMVIBE_QA_ARTIFACTS;
export const api = "http://127.0.0.1:18730/api/v1";

export async function artifact(name) {
  if (!artifactDir) return undefined;
  await mkdir(artifactDir, { recursive: true });
  return path.join(artifactDir, name);
}

export async function screenshot(page, name) {
  const output = await artifact(name + ".png");
  if (output) await page.screenshot({ path: output, animations: "disabled" });
}

export async function launch(t, engine = "chromium") {
  const args = ["--disable-background-networking", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"];
  const browser = await { chromium, firefox, webkit }[engine].launch(engine === "chromium"
    ? { args, channel: process.env.DORMVIBE_BROWSER_CHANNEL }
    : {});
  t.after(() => browser.close());
  return browser;
}

const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain; charset=utf-8" };

export async function serve(t, demo) {
  const directory = path.join(web, demo ? "dist-demo" : "dist");
  await stat(path.join(directory, "index.html"));
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const route = demo ? pathname.replace(/^\/preview(?=\/)/, "") : pathname;
    let file;
    if (route === "/" || (!demo && !route.includes("."))) file = "index.html";
    else if (route === "/DORMVIBE_LICENSE.txt" || route === "/THIRD_PARTY_NOTICES.txt") file = route.slice(1);
    else if (/^\/assets\/[\w.-]+\.(?:js|css)$/.test(route)) file = route.slice(1);
    if (!file || request.method !== "GET") return response.writeHead(404).end();
    const filename = path.join(directory, file);
    try {
      const { size } = await stat(filename);
      response.writeHead(200, { "Content-Type": mime[path.extname(filename)], "Content-Length": size });
      createReadStream(filename).on("error", () => response.destroy()).pipe(response);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  return `http://127.0.0.1:${server.address().port}`;
}

export async function startApi(t, origin) {
  const portProbe = createServer();
  await new Promise((resolve, reject) => {
    portProbe.once("error", reject);
    portProbe.listen(18730, "127.0.0.1", () => portProbe.close(resolve));
  });
  const temp = await mkdtemp(path.join(tmpdir(), "dormvibe-e2e-"));
  const python = process.env.DORMVIBE_TEST_PYTHON || (process.platform === "win32" ? "python" : "python3");
  const child = spawn(python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "18730"], {
    cwd: path.resolve(web, "../api"),
    env: {
      ...process.env, APP_ENV: "local", PYTHON_DOTENV_DISABLED: "1", LIVE_GENERATION_ENABLED: "false",
      MINIMAX_API_KEY: "", DATABASE_URL: "sqlite:///" + path.join(temp, "test.sqlite").replaceAll("\\", "/"),
      STORAGE_DIR: path.join(temp, "images"), APP_CORS_ORIGINS: origin, JWT_SECRET: randomBytes(48).toString("base64url"),
    },
    stdio: ["ignore", "ignore", "pipe"],
    windowsHide: true,
  });
  let error, log = "";
  child.once("error", problem => { error = problem; });
  child.stderr.on("data", part => { log = (log + part).slice(-4000); });
  t.after(async () => {
    if (child.exitCode === null && child.pid) {
      const stopped = new Promise(resolve => child.once("exit", resolve));
      child.kill();
      await stopped;
    }
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  });
  for (let attempt = 0; attempt < 80; attempt++) {
    if (error || child.exitCode !== null) throw error ?? new Error(log);
    if (log.includes("Uvicorn running")) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.fail("The disposable API did not start. " + log);
}
