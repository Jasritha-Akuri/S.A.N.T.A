import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const BUNDLED = /\$bunfs|~bun/i.test(import.meta.dir);
export const ROOT = BUNDLED ? dirname(process.execPath) : join(import.meta.dir, "..");
const ENV_PATH = join(ROOT, ".env");

// The app is often started from a shortcut. Always read .env next to the app.
try {
  if (existsSync(ENV_PATH)) {
    for (const raw of readFileSync(ENV_PATH, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
      if (!match) continue;
      let value = match[2].trim();
      if (
        value.length >= 2 &&
        ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'")))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[match[1]] === undefined) process.env[match[1]] = value;
    }
  }
} catch {
  // If .env cannot be read, the app falls back to existing environment values.
}

export type Provider = "gemini" | "openai" | "openrouter" | "santa";

export const PROVIDERS: Record<
  Provider,
  {
    label: string;
    envKey: string;
    defaultModel: string;
    keyUrl: string;
    keyLabel: string;
    needsKey: boolean;
  }
> = {
  santa: {
    label: "S.A.N.T.A Core (own AI)",
    envKey: "SANTA_CORE_KEY",
    defaultModel: "santa-core-1",
    keyUrl: "",
    keyLabel: "",
    needsKey: false,
  },
  gemini: {
    label: "Google Gemini",
    envKey: "GEMINI_API_KEY",
    defaultModel: "gemini-flash-lite-latest",
    keyUrl: "https://aistudio.google.com/app/apikey",
    keyLabel: "Get a Gemini API key",
    needsKey: true,
  },
  openai: {
    label: "OpenAI",
    envKey: "OPENAI_API_KEY",
    defaultModel: "gpt-4o-mini",
    keyUrl: "https://platform.openai.com/api-keys",
    keyLabel: "Get an OpenAI API key",
    needsKey: true,
  },
  openrouter: {
    label: "OpenRouter",
    envKey: "OPENROUTER_API_KEY",
    defaultModel: "google/gemini-2.5-flash",
    keyUrl: "https://openrouter.ai/keys",
    keyLabel: "Get an OpenRouter API key",
    needsKey: true,
  },
};

export interface Settings {
  provider: Provider;
  model: string;
  hasKey: boolean;
  apiKey: string;
}

function currentProvider(): Provider {
  const value = (process.env.SANTA_PROVIDER || process.env.JARVIS_PROVIDER || "santa")
    .trim()
    .toLowerCase();
  return (value in PROVIDERS ? value : "santa") as Provider;
}

export function loadSettings(): Settings {
  const provider = currentProvider();
  const model = (process.env.SANTA_MODEL || process.env.JARVIS_MODEL || "").trim() ||
    PROVIDERS[provider].defaultModel;
  const apiKey = (process.env[PROVIDERS[provider].envKey] || "").trim();
  const local = !PROVIDERS[provider].needsKey;
  return { provider, model, hasKey: local || Boolean(apiKey), apiKey };
}

export function publicSettings() {
  const settings = loadSettings();
  return {
    provider: settings.provider,
    model: settings.model,
    hasKey: settings.hasKey,
    providers: (Object.keys(PROVIDERS) as Provider[]).map((id) => ({
      id,
      ...PROVIDERS[id],
    })),
  };
}

function formatEnvValue(value: string): string {
  if (/^[A-Za-z0-9_./:@+\-]*$/.test(value)) return value;
  return JSON.stringify(value);
}

function writeEnv(updates: Record<string, string>) {
  const lines = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, "utf8").split(/\r?\n/) : [];
  const newLines: string[] = [];
  for (const [key, value] of Object.entries(updates)) {
    const line = `${key}=${formatEnvValue(value)}`;
    const pattern = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`);
    const index = lines.findIndex((item) => pattern.test(item));
    if (index >= 0) {
      lines[index] = line;
    } else {
      newLines.push(line);
    }
  }
  if (newLines.length > 0) {
    if (lines.length > 0 && lines[lines.length - 1] !== "") lines.push("");
    lines.push(...newLines);
  }
  writeFileSync(ENV_PATH, lines.join("\n").replace(/\n*$/, "\n"), "utf8");
}

export function saveSettings(input: unknown): Settings {
  if (!input || typeof input !== "object") throw new Error("Invalid settings.");
  const body = input as Record<string, unknown>;

  const provider = String(body.provider ?? "").trim().toLowerCase() as Provider;
  if (!(provider in PROVIDERS)) throw new Error("Unknown AI service.");

  const model =
    String(body.model ?? "").trim() || PROVIDERS[provider].defaultModel;
  if (model.length > 120 || !/^[A-Za-z0-9._:/@+\- ]+$/.test(model)) {
    throw new Error("Invalid model name.");
  }

  const apiKey = String(body.apiKey ?? "").trim();
  if (apiKey.length > 700 || /[\r\n]/.test(apiKey)) {
    throw new Error("Invalid API key.");
  }

  const envKey = PROVIDERS[provider].envKey;
  const updates: Record<string, string> = {
    SANTA_PROVIDER: provider,
    SANTA_MODEL: model,
  };
  if (apiKey && PROVIDERS[provider].needsKey) updates[envKey] = apiKey;

  writeEnv(updates);
  process.env.SANTA_PROVIDER = provider;
  process.env.SANTA_MODEL = model;
  if (apiKey && PROVIDERS[provider].needsKey) process.env[envKey] = apiKey;

  return loadSettings();
}
