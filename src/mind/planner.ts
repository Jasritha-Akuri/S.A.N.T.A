// S.A.N.T.A Core command planner: turns typed desktop commands into safe app actions.
// No outside AI is used. The rules here are written for this app.
import type { Plan, SantaAction } from "../ai";

const SITES: Record<string, string> = {
  youtube: "https://www.youtube.com",
  google: "https://www.google.com",
  gmail: "https://mail.google.com",
  maps: "https://www.google.com/maps",
  "google maps": "https://www.google.com/maps",
  whatsapp: "https://web.whatsapp.com",
  instagram: "https://www.instagram.com",
  facebook: "https://www.facebook.com",
  twitter: "https://x.com",
  x: "https://x.com",
  github: "https://github.com",
  wikipedia: "https://www.wikipedia.org",
  amazon: "https://www.amazon.in",
  flipkart: "https://www.flipkart.com",
  netflix: "https://www.netflix.com",
  spotify: "https://open.spotify.com",
  linkedin: "https://www.linkedin.com",
  reddit: "https://www.reddit.com",
  "stack overflow": "https://stackoverflow.com",
  stackoverflow: "https://stackoverflow.com",
  translate: "https://translate.google.com",
  drive: "https://drive.google.com",
  "google drive": "https://drive.google.com",
  docs: "https://docs.google.com",
  "google docs": "https://docs.google.com",
  news: "https://news.google.com",
};

const KEY_WORDS: Record<string, string> = {
  enter: "ENTER", return: "ENTER",
  esc: "ESC", escape: "ESC",
  tab: "TAB",
  space: "SPACE", spacebar: "SPACE",
  backspace: "BACKSPACE", "back space": "BACKSPACE",
  delete: "DELETE", del: "DELETE",
  insert: "INSERT", ins: "INSERT",
  up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT",
  home: "HOME", end: "END",
  pageup: "PAGEUP", pagedown: "PAGEDOWN",
  printscreen: "PRINTSCREEN",
  ctrl: "CTRL", control: "CTRL",
  alt: "ALT", shift: "SHIFT",
  win: "WIN", windows: "WIN", super: "WIN",
  f1: "F1", f2: "F2", f3: "F3", f4: "F4", f5: "F5", f6: "F6",
  f7: "F7", f8: "F8", f9: "F9", f10: "F10", f11: "F11", f12: "F12",
};

const SHORTCUTS: Record<string, string> = {
  copy: "CTRL+C",
  paste: "CTRL+V",
  cut: "CTRL+X",
  undo: "CTRL+Z",
  redo: "CTRL+Y",
  "select all": "CTRL+A",
  save: "CTRL+S",
  print: "CTRL+P",
  "close tab": "CTRL+W",
  "new tab": "CTRL+T",
  "reopen tab": "CTRL+SHIFT+T",
  refresh: "F5",
  reload: "F5",
  "switch window": "ALT+TAB",
  "switch app": "ALT+TAB",
  "close window": "ALT+F4",
  "close app": "ALT+F4",
  "show desktop": "WIN+D",
  "run dialog": "WIN+R",
  "open run": "WIN+R",
  "task manager": "CTRL+SHIFT+ESC",
  screenshot: "PRINTSCREEN",
  "windows search": "WIN+S",
  "lock screen": "WIN+L",
};

function cleanPrefix(text: string): string {
  return text
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/^(?:hey[,\s]+|ok[,\s]+|okay[,\s]+|santa[,\s]+|please[,\s]+)+/i, "")
    .replace(/^(?:can|could|would|will)\s+you\s+(?:please\s+)?/i, "")
    .replace(/^(?:i\s+want|i\s+need|i'd\s+like)\s+(?:you\s+)?to\s+/i, "")
    .replace(/^please\s+/i, "")
    .trim();
}

function isUrlLike(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(value) || /^ms-[a-z0-9-]+:[^\s]*$/i.test(value);
}

function looksLikeDomain(value: string): boolean {
  return /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/i.test(value);
}

function webUrl(value: string): string | null {
  const v = value.trim();
  if (isUrlLike(v)) return v;
  const site = SITES[v.toLowerCase()];
  if (site) return site;
  if (looksLikeDomain(v)) return `https://${v}`;
  return null;
}

function searchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query).replace(/%20/g, "+")}`;
}

function parseKeys(raw: string): string | null {
  let text = raw.trim().toLowerCase();
  text = text
    .replace(/^(?:the\s+)?/, "")
    .replace(/\s+key$/i, "")
    .replace(/\bpage\s+down\b/g, "pagedown")
    .replace(/\bpage\s+up\b/g, "pageup")
    .replace(/\bprint\s+screen\b/g, "printscreen")
    .replace(/\bspace\s*bar\b/g, "space")
    .replace(/\b(up|down|left|right)\s+arrow\b/g, "$1")
    .replace(/\bwindows\s+key\b/g, "win")
    .replace(/\bplus\b/g, "+");
  const parts = text.split(/\s*[+\-]\s*|\s+/).filter(Boolean);
  if (!parts.length) return null;
  const keys: string[] = [];
  for (const part of parts) {
    const key = KEY_WORDS[part] || (/^[a-z0-9]$/.test(part) ? part.toUpperCase() : "");
    if (!key) return null;
    if (!keys.includes(key)) keys.push(key);
  }
  return keys.join("+");
}

function parseClause(rawClause: string): SantaAction[] | null {
  // Type / write text first: keep its exact case and punctuation.
  const typed = /^(?:(?:hey|ok|okay|santa|please)[,\s]+)*(?:(?:can|could|would|will)\s+you\s+(?:please\s+)?|(?:i\s+want|i\s+need|i'd\s+like)\s+(?:you\s+)?to\s+)?(?:type|write)\s+(.+)$/i.exec(
    rawClause.trim(),
  );
  if (typed) {
    let text = typed[1].trim();
    if (/^["'].*["']$/.test(text) && text.length >= 2) text = text.slice(1, -1);
    if (!text) return null;
    return [{ type: "type", text }];
  }

  const original = cleanPrefix(rawClause);
  if (!original) return null;
  const lower = original.toLowerCase();
  let match: RegExpExecArray | null = null;

  // Shortcut words: copy, paste, save, new tab...
  if (SHORTCUTS[lower]) return [{ type: "key", keys: SHORTCUTS[lower] }];

  // Open / launch / start / run.
  match = /^(?:open|launch|start|run)\s+(.+)$/i.exec(original);
  if (match) {
    let target = match[1].trim().replace(/^(?:the|my|a)\s+/i, "");
    target = target.replace(/\s+(?:app|application|website|site|page|browser)$/i, "").trim();
    const url = webUrl(target);
    if (url) return [{ type: "open", target: url }];
    if (!/[\r\n"'<>`|]/.test(target)) return [{ type: "open", target }];
    return null;
  }

  // Search the web.
  match = /^(?:search|google|look\s+up|search\s+the\s+web|find\s+online)\b\s*(.*)$/i.exec(original);
  if (match) {
    const rest = match[1].trim().replace(/^(?:for|about)\s+/i, "").trim();
    if (rest) return [{ type: "open", target: searchUrl(rest) }];
    return null;
  }

  // Go to / visit / navigate to.
  match = /^(?:go\s+to|navigate\s+to|visit|browse)\s+(.+)$/i.exec(original);
  if (match) {
    const target = match[1].trim().replace(/^(?:the\s+)?(?:website|site|page)\s+/i, "");
    const url = webUrl(target);
    if (url) return [{ type: "open", target: url }];
    return null;
  }

  // Press keys.
  match = /^(?:press|hit|tap)\s+(.+)$/i.exec(original);
  if (match) {
    const keys = parseKeys(match[1]);
    if (!keys) return null;
    return [{ type: "key", keys }];
  }

  // Click.
  match = /^(double[\s-]?click|right[\s-]?click|click)\s*(?:at\s+)?(.+)$/i.exec(original);
  if (match) {
    const kind = match[1].toLowerCase();
    const rest = match[2].trim().toLowerCase();
    let x = NaN;
    let y = NaN;
    if (/^(?:the\s+)?(?:center|centre|middle)$/.test(rest)) {
      x = 500;
      y = 500;
    } else {
      const nums = rest.match(/-?\d+(?:\.\d+)?/g);
      if (nums && nums.length >= 2) {
        x = Number(nums[0]);
        y = Number(nums[1]);
      }
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (x < 0 || x > 1000 || y < 0 || y > 1000) return null;
    const action: SantaAction = {
      type: "click",
      x,
      y,
      button: kind.startsWith("right") ? "right" : "left",
      count: kind.startsWith("double") ? 2 : 1,
    };
    return [action];
  }

  // Scroll.
  match = /^scroll(?:\s+(down|up))?(?:\s+(\d+))?(?:\s+times?)?$/i.exec(lower);
  if (match) {
    const amount = match[2] ? Math.min(15, Math.max(1, Number(match[2]))) : 3;
    return [
      {
        type: "scroll",
        x: 500,
        y: 500,
        direction: match[1] === "up" ? "up" : "down",
        amount,
      },
    ];
  }

  // Wait.
  match = /^wait(?:\s+for)?(?:\s+(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)?)?$/i.exec(lower);
  if (match) {
    const seconds = match[1] ? Number(match[1]) : 1;
    if (!Number.isFinite(seconds)) return null;
    return [{ type: "wait", seconds: Math.min(10, Math.max(0.2, seconds)) }];
  }

  return null;
}

function parseParts(parts: string[]): SantaAction[] | null {
  const all: SantaAction[] = [];
  for (const part of parts) {
    const actions = parseClause(part);
    if (!actions) return null;
    all.push(...actions);
  }
  if (!all.length) return null;
  // Give an opened app a moment before the next step.
  const withWaits: SantaAction[] = [];
  for (let i = 0; i < all.length; i++) {
    const action = all[i];
    withWaits.push(action);
    const next = all[i + 1];
    if (action.type === "open" && next && next.type !== "wait") {
      withWaits.push({ type: "wait", seconds: 1.5 });
    }
  }
  return withWaits.slice(0, 8);
}

export function planCommand(command: string): Plan {
  const text = String(command || "").trim();
  const guidance =
    "I cannot do that as a desktop step yet. I am S.A.N.T.A Core, your own AI. I can open apps and sites, search the web, type text, press keys, click at a point (0 to 1000), scroll and wait. For example: open notepad, search for winter poems, open youtube, type Hello world, press ctrl+s, scroll down 3. For questions, just ask me.";

  let actions: SantaAction[] | null = null;
  if (/\s+then\s+|;/i.test(text)) {
    actions = parseParts(text.split(/\s*(?:;|,?\s+then\s+)\s*/i).filter((p) => p.trim()));
  }
  if (!actions && /\s+and\s+/i.test(text)) {
    const parts = text.split(/\s+and\s+/i).filter((p) => p.trim());
    const each = parts.length > 1 && parts.every((p) => parseClause(p));
    if (each) actions = parseParts(parts);
  }
  if (!actions) actions = parseParts([text]);

  if (!actions) {
    return { say: guidance, done: true, actions: [] };
  }

  return {
    say: "On it.",
    done: true,
    actions,
  };
}
