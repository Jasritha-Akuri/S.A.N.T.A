import { existsSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import { ROOT, loadSettings, publicSettings, saveSettings } from "./config";
import { answerQuestion, planNext } from "./ai";
import { captureScreen, runAction, windowAction } from "./actions";

const PUBLIC_MODE = process.env.SANTA_PUBLIC === "1" || process.argv.includes("--public");
const HOST = process.env.SANTA_HOST || (PUBLIC_MODE ? "0.0.0.0" : "127.0.0.1");
// The desktop app always uses its own port. The public web app reads the host's PORT.
const PORT = Number(
  process.env.SANTA_PORT || process.env.JARVIS_PORT || (PUBLIC_MODE ? process.env.PORT : "") || 4317,
);
const PUBLIC_DIR = normalize(join(ROOT, "public"));
const MAX_BODY = 16 * 1024 * 1024;
const PUBLIC_BLOCKED = new Set(["/api/settings", "/api/screenshot", "/api/window", "/api/act", "/api/plan"]);
const chatHits = new Map<string, number[]>();

function rateLimited(req: Request): boolean {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "local";
  const now = Date.now();
  const recent = (chatHits.get(ip) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 30) {
    chatHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  chatHits.set(ip, recent);
  if (chatHits.size > 5000) chatHits.clear();
  return false;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isLocalRequest(req: Request): boolean {
  if (PUBLIC_MODE) {
    // On the public web the page and the API share one origin.
    const origin = req.headers.get("origin");
    if (!origin) return true;
    try {
      return new URL(origin).host === (req.headers.get("host") || "");
    } catch {
      return false;
    }
  }
  const allowedHosts = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
  const host = req.headers.get("host") || "";
  if (!allowedHosts.includes(host)) return false;
  const origin = req.headers.get("origin");
  if (origin && !allowedHosts.some((item) => origin === `http://${item}`)) return false;
  return true;
}

async function readJson(req: Request): Promise<any> {
  const contentType = (req.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    throw new Error("The request must use JSON.");
  }
  const length = Number(req.headers.get("content-length") || 0);
  if (length > MAX_BODY) throw new Error("The request is too large.");
  const text = await req.text();
  if (text.length > MAX_BODY) throw new Error("The request is too large.");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("The request was not valid JSON.");
  }
}

async function handleApi(req: Request, url: URL): Promise<Response> {
  if (!isLocalRequest(req)) return json({ error: "Forbidden." }, 403);

  const pathname = url.pathname;

  if (PUBLIC_MODE && PUBLIC_BLOCKED.has(pathname)) {
    return json({ error: "This is the web version. It can chat only. Desktop control works in the local desktop app." }, 403);
  }

  if (pathname === "/api/status" && req.method === "GET") {
    return json({ ...publicSettings(), publicMode: PUBLIC_MODE });
  }

  if (pathname === "/api/settings" && req.method === "POST") {
    try {
      const body = await readJson(req);
      saveSettings(body);
      return json(publicSettings());
    } catch (error) {
      return json({ error: errorMessage(error) }, 400);
    }
  }

  if (pathname === "/api/screenshot" && req.method === "POST") {
    try {
      const body = await readJson(req);
      const shot = await captureScreen(Boolean(body.hide));
      return json(shot);
    } catch (error) {
      return json({ error: errorMessage(error) }, 500);
    }
  }

  if (pathname === "/api/window" && req.method === "POST") {
    try {
      const body = await readJson(req);
      const action = String(body.action || "");
      if (action !== "minimize" && action !== "restore") {
        throw new Error("Unknown window action.");
      }
      const found = await windowAction(action);
      return json({ ok: true, found });
    } catch (error) {
      return json({ error: errorMessage(error) }, 400);
    }
  }

  if (pathname === "/api/act" && req.method === "POST") {
    try {
      const body = await readJson(req);
      const result = await runAction(body.action);
      return json(result);
    } catch (error) {
      return json({ error: errorMessage(error) }, 400);
    }
  }

  if (pathname === "/api/chat" && req.method === "POST") {
    if (PUBLIC_MODE && rateLimited(req)) {
      return json({ error: "Too many questions. Wait a minute and try again." }, 429);
    }
    try {
      const body = await readJson(req);
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (!question) throw new Error("The question is empty.");
      if (question.length > 4000) {
        throw new Error("The question is too long. Keep it under 4000 characters.");
      }
      const history = typeof body.history === "string" ? body.history.slice(-8000) : "";
      if (!loadSettings().hasKey) {
        throw new Error("No API key is saved. Open Settings and add your key first.");
      }
      const answer = await answerQuestion({ question, history });
      return json({ answer });
    } catch (error) {
      return json({ error: errorMessage(error) }, 502);
    }
  }

  if (pathname === "/api/plan" && req.method === "POST") {
    try {
      const body = await readJson(req);

      const command = typeof body.command === "string" ? body.command.trim() : "";
      if (!command) throw new Error("The command is empty.");
      if (command.length > 4000) {
        throw new Error("The command is too long. Keep it under 4000 characters.");
      }

      const step = Math.min(20, Math.max(1, Math.trunc(Number(body.step) || 1)));
      const maxSteps = Math.min(20, Math.max(1, Math.trunc(Number(body.maxSteps) || 10)));
      const history = typeof body.history === "string" ? body.history.slice(-16_000) : "";
      const screenshot = typeof body.screenshot === "string" ? body.screenshot : "";
      if (!screenshot.startsWith("data:image/")) {
        throw new Error("No screenshot was given.");
      }

      const settings = loadSettings();
      if (!settings.hasKey) {
        throw new Error("No API key is saved. Open Settings and add your key first.");
      }

      const plan = await planNext({
        command,
        step,
        maxSteps,
        history,
        dataUrl: screenshot,
        width: Number(body.screen?.width) || 0,
        height: Number(body.screen?.height) || 0,
      });
      return json(plan);
    } catch (error) {
      return json({ error: errorMessage(error) }, 502);
    }
  }

  return json({ error: "Not found." }, 404);
}

function findBrowser(): string | null {
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const localAppData = process.env.LOCALAPPDATA || "";
  const candidates = [
    process.env.SANTA_BROWSER,
    process.env.JARVIS_BROWSER,
    join(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
    join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
    localAppData && join(localAppData, "Microsoft", "Edge", "Application", "msedge.exe"),
    join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
    join(programFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
    localAppData && join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function openAppWindow(url: string) {
  const browser = findBrowser();
  if (browser) {
    return Bun.spawn(
      [
        browser,
        `--app=${url}`,
        "--window-size=1600,1000",
        "--start-maximized",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-features=msEdgeFloatingButton,msEdgeFirstRunExperience,msEdgeWelcomePage",
      ],
      { stdout: "ignore", stderr: "ignore", stdin: "ignore" },
    );
  }
  return Bun.spawn(["cmd.exe", "/c", "start", "", url], {
    stdout: "ignore",
    stderr: "ignore",
    stdin: "ignore",
  });
}

// A browser that takes over a new window needs a moment before we exit.
async function openAppWindowAndWait(url: string) {
  try {
    const child = openAppWindow(url);
    await Promise.race([child.exited, Bun.sleep(3000)]);
  } catch {
    // The browser could not be started.
  }
}

const appUrl = `http://${HOST}:${PORT}`;

async function santaAlreadyRunning(): Promise<boolean> {
  try {
    const res = await fetch(`${appUrl}/api/status`, {
      signal: AbortSignal.timeout(900),
    });
    if (!res.ok) return false;
    const data: any = await res.json().catch(() => null);
    return Boolean(data && Array.isArray(data.providers));
  } catch {
    return false;
  }
}

function showErrorBox(message: string) {
  try {
    const dialogScript = join(ROOT, "scripts", "dialog.ps1");
    if (!existsSync(dialogScript)) return;
    const encoded = Buffer.from(message, "utf16le").toString("base64");
    Bun.spawn(
      [
        "powershell.exe",
        "-NoProfile",
        "-NonInteractive",
        "-WindowStyle",
        "Hidden",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        dialogScript,
        "-MessageBase64",
        encoded,
      ],
      { stdout: "ignore", stderr: "ignore", stdin: "ignore", windowsHide: true },
    );
  } catch {
    // There is no UI available to show the error.
  }
}

// A second launch must bring back the running app instead of starting twice.
// On a public server, many visitors use the same process.
if (!PUBLIC_MODE && (await santaAlreadyRunning())) {
  const restored = await windowAction("restore").catch(() => false);
  if (!restored) await openAppWindowAndWait(appUrl);
  process.exit(0);
}

let server: ReturnType<typeof Bun.serve>;
try {
  server = Bun.serve({
    hostname: HOST,
    port: PORT,
    async fetch(req) {
      const url = new URL(req.url);

      if (url.pathname.startsWith("/api/")) {
        return handleApi(req, url);
      }

      if (req.method !== "GET" && req.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405 });
      }

      if (url.pathname === "/favicon.ico") {
        return new Response(null, { status: 204 });
      }

      let pathname: string;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return new Response("Bad request", { status: 400 });
      }
      if (pathname === "/") pathname = "/index.html";

      const filePath = normalize(join(PUBLIC_DIR, pathname));
      if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + sep)) {
        return new Response("Forbidden", { status: 403 });
      }

      const file = Bun.file(filePath);
      if (!(await file.exists())) {
        return new Response("Not found", { status: 404 });
      }

      const headers: Record<string, string> = { "Cache-Control": "no-store" };
      if (filePath.endsWith(".html")) headers["Content-Type"] = "text/html; charset=utf-8";
      else if (filePath.endsWith(".css")) headers["Content-Type"] = "text/css; charset=utf-8";
      else if (filePath.endsWith(".js")) headers["Content-Type"] = "text/javascript; charset=utf-8";
      else if (filePath.endsWith(".jpg") || filePath.endsWith(".jpeg")) headers["Content-Type"] = "image/jpeg";
      else if (filePath.endsWith(".png")) headers["Content-Type"] = "image/png";
      else if (filePath.endsWith(".svg")) headers["Content-Type"] = "image/svg+xml";
      else if (filePath.endsWith(".webp")) headers["Content-Type"] = "image/webp";
      else if (filePath.endsWith(".ico")) headers["Content-Type"] = "image/x-icon";
      else if (filePath.endsWith(".woff2")) headers["Content-Type"] = "font/woff2";
      return new Response(file, { headers });
    },
    error(error) {
      return json({ error: errorMessage(error) }, 500);
    },
  });
} catch (error) {
  const message = errorMessage(error);
  if (!PUBLIC_MODE && /EADDRINUSE|address already in use/i.test(message) && (await santaAlreadyRunning())) {
    const restored = await windowAction("restore").catch(() => false);
    if (!restored) await openAppWindowAndWait(appUrl);
    process.exit(0);
  }
  if (!PUBLIC_MODE) showErrorBox(`S.A.N.T.A could not start.\n\n${message}`);
  console.error(message);
  process.exit(1);
}

console.log("");
console.log("  S.A.N.T.A. (Santa AI) is running.");
console.log(PUBLIC_MODE ? `  Public web mode on port ${PORT}. Desktop actions are off.` : `  Open: ${appUrl}`);
console.log("  App folder: " + ROOT);
console.log("  Press Ctrl+C to stop it.");
console.log("");

if (!PUBLIC_MODE && process.env.SANTA_NO_OPEN !== "1" && process.env.JARVIS_NO_OPEN !== "1") {
  openAppWindow(appUrl);
}

export default server;
