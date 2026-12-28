import { join } from "node:path";
import { ROOT } from "./config";
import type { SantaAction } from "./ai";

const SCRIPTS = join(ROOT, "scripts");
const WINDOW_TITLE = "S.A.N.T.A Control";
const PS_ARGS = [
  "-NoProfile",
  "-NonInteractive",
  "-STA",
  "-WindowStyle",
  "Hidden",
  "-ExecutionPolicy",
  "Bypass",
  "-File",
];

function lastLine(text: string): string {
  return text.trim().split(/\r?\n/).filter(Boolean).pop() || "";
}

async function runPowerShell(
  script: string,
  args: string[],
  timeoutMs = 30_000,
): Promise<any> {
  let proc: ReturnType<typeof Bun.spawn>;
  try {
    proc = Bun.spawn(["powershell.exe", ...PS_ARGS, script, ...args], {
      stdout: "pipe",
      stderr: "pipe",
      stdin: "ignore",
      windowsHide: true,
    });
  } catch (error) {
    throw new Error(`Could not start PowerShell: ${(error as Error).message}`);
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try {
      proc.kill();
    } catch {
      // The process may already be gone.
    }
  }, timeoutMs);

  try {
    const [stdout, stderr] = await Promise.all([
      new Response(proc.stdout as ReadableStream).text(),
      new Response(proc.stderr as ReadableStream).text(),
      proc.exited,
    ]);

    if (timedOut) throw new Error("The system command took too long.");

    let data: any = null;
    const line = lastLine(stdout);
    if (line) {
      try {
        data = JSON.parse(line);
      } catch {
        data = null;
      }
    }

    if (!data || data.ok !== true) {
      const message =
        data?.error ||
        lastLine(stderr) ||
        line.slice(-300) ||
        "PowerShell did not return a result.";
      throw new Error(String(message).slice(0, 500));
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export interface Screenshot {
  dataUrl: string;
  width: number;
  height: number;
  left: number;
  top: number;
  imageWidth: number;
  imageHeight: number;
  capturedAt: string;
}

export async function captureScreen(hideSelf: boolean): Promise<Screenshot> {
  const args = ["-MaxWidth", "1440", "-Quality", "72"];
  if (hideSelf) {
    // Hide the app window first, then let the screen settle before capture.
    await windowAction("minimize").catch(() => false);
    await Bun.sleep(350);
  }

  const data = await runPowerShell(join(SCRIPTS, "capture.ps1"), args, 30_000);
  if (!data.image) throw new Error("The screen capture was empty.");

  return {
    dataUrl: `data:${data.mime || "image/jpeg"};base64,${data.image}`,
    width: Number(data.width) || 0,
    height: Number(data.height) || 0,
    left: Number(data.left) || 0,
    top: Number(data.top) || 0,
    imageWidth: Number(data.imageWidth) || 0,
    imageHeight: Number(data.imageHeight) || 0,
    capturedAt: new Date().toISOString(),
  };
}

export async function windowAction(action: "minimize" | "restore"): Promise<boolean> {
  const data = await runPowerShell(
    join(SCRIPTS, "window.ps1"),
    ["-Action", action, "-Title", WINDOW_TITLE],
    15_000,
  );
  return Boolean(data.found);
}

const APP_ALIASES: Record<string, string> = {
  calculator: "calc.exe",
  calc: "calc.exe",
  notepad: "notepad.exe",
  paint: "mspaint.exe",
  "paint brush": "mspaint.exe",
  explorer: "explorer.exe",
  files: "explorer.exe",
  "file explorer": "explorer.exe",
  edge: "msedge.exe",
  "microsoft edge": "msedge.exe",
  chrome: "chrome.exe",
  "google chrome": "chrome.exe",
  firefox: "firefox.exe",
  terminal: "wt.exe",
  "windows terminal": "wt.exe",
  cmd: "cmd.exe",
  "command prompt": "cmd.exe",
  powershell: "powershell.exe",
  settings: "ms-settings:",
  "windows settings": "ms-settings:",
  "task manager": "taskmgr.exe",
  taskmgr: "taskmgr.exe",
  control: "control.exe",
  "control panel": "control.exe",
  "snipping tool": "ms-screenclip:",
  snipping: "ms-screenclip:",
  screenshot: "ms-screenclip:",
  store: "ms-windows-store:",
  "microsoft store": "ms-windows-store:",
  photos: "ms-photos:",
  spotify: "spotify:",
  discord: "discord:",
  steam: "steam:",
  whatsapp: "whatsapp:",
  telegram: "tg:",
  code: "code",
  "vs code": "code",
  "visual studio code": "code",
  word: "winword.exe",
  "microsoft word": "winword.exe",
  excel: "excel.exe",
  "microsoft excel": "excel.exe",
  powerpoint: "powerpnt.exe",
  "microsoft powerpoint": "powerpnt.exe",
  outlook: "outlook.exe",
  onenote: "onenote.exe",
  "media player": "wmplayer.exe",
  mediaplayer: "wmplayer.exe",
  wmplayer: "wmplayer.exe",
  vlc: "vlc.exe",
  zoom: "zoom.exe",
  teams: "msteams:",
  "microsoft teams": "msteams:",
};

export function resolveOpenTarget(raw: string): string {
  const target = raw.trim();
  if (!target) throw new Error("No app or link was given.");
  if (/[\r\n"'<>`|]/.test(target)) {
    throw new Error("I can only open a simple app name or web link.");
  }

  const alias = APP_ALIASES[target.toLowerCase().replace(/\s+/g, " ")];
  if (alias) return alias;

  if (/^https?:\/\/[^\s]+$/i.test(target)) return target;

  if (/^ms-[a-z0-9-]+:[^\s]*$/i.test(target)) return target;

  const protocol = /^([a-z][a-z0-9+.-]{1,31}):([^\s]+)$/i.exec(target);
  if (protocol) {
    const scheme = protocol[1].toLowerCase();
    const allowed = new Set(["mailto", "spotify", "whatsapp", "tg", "msteams", "calculator"]);
    if (allowed.has(scheme)) return target;
    throw new Error(`I cannot open links that start with "${scheme}:".`);
  }

  if (
    /^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/.test(target) &&
    !target.includes("..")
  ) {
    return target;
  }

  throw new Error(
    "I can only open a web link, a Windows link, or a simple app name with no spaces or arguments.",
  );
}

export function describeAction(action: SantaAction): string {
  switch (action.type) {
    case "click": {
      const verb =
        action.count === 2
          ? "Double-click"
          : action.button === "right"
            ? "Right-click"
            : "Click";
      return `${verb} at ${Math.round(action.x)}, ${Math.round(action.y)}`;
    }
    case "type": {
      const preview = action.text.replace(/\s+/g, " ").trim();
      const short = preview.length > 60 ? `${preview.slice(0, 60)}...` : preview;
      return `Type "${short}"`;
    }
    case "key":
      return `Press ${action.keys}`;
    case "scroll":
      return `Scroll ${action.direction} ${action.amount}`;
    case "open": {
      const target =
        action.target.length > 70 ? `${action.target.slice(0, 70)}...` : action.target;
      return `Open ${target}`;
    }
    case "wait":
      return `Wait ${action.seconds}s`;
    case "confirm":
      return "Ask for approval";
  }
}

export async function runAction(action: SantaAction): Promise<{ ok: true; message: string }> {
  if (!action || typeof action !== "object" || Array.isArray(action)) {
    throw new Error("No action was given.");
  }
  if (action.type === "confirm") {
    throw new Error("This action needs your approval first.");
  }
  if (action.type === "wait") {
    const seconds = Math.min(10, Math.max(0.1, Number(action.seconds) || 1));
    await Bun.sleep(seconds * 1000);
    return { ok: true, message: describeAction(action) };
  }

  let payload: SantaAction = action;
  if (action.type === "open") {
    payload = { type: "open", target: resolveOpenTarget(action.target) };
  }

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
  await runPowerShell(
    join(SCRIPTS, "input.ps1"),
    ["-PayloadBase64", encoded],
    action.type === "open" ? 20_000 : 15_000,
  );
  return { ok: true, message: describeAction(payload) };
}
