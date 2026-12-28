// S.A.N.T.A Core memory: small facts the user teaches, kept in data/mind-memory.json on this computer.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../config";

export interface LearnedFact {
  q: string;
  a: string;
}

export interface MindMemory {
  name: string;
  notes: string[];
  learned: LearnedFact[];
}

const DATA_DIR = join(ROOT, "data");
const FILE = join(DATA_DIR, "mind-memory.json");

export function loadMemory(): MindMemory {
  const empty: MindMemory = { name: "", notes: [], learned: [] };
  try {
    if (!existsSync(FILE)) return empty;
    const data = JSON.parse(readFileSync(FILE, "utf8"));
    return {
      name: typeof data?.name === "string" ? data.name.slice(0, 60) : "",
      notes: Array.isArray(data?.notes)
        ? data.notes.filter((n: unknown) => typeof n === "string").slice(-50)
        : [],
      learned: Array.isArray(data?.learned)
        ? data.learned
            .filter((item: any) => typeof item?.q === "string" && typeof item?.a === "string")
            .slice(-500)
            .map((item: any) => ({ q: item.q.slice(0, 200), a: item.a.slice(0, 1000) }))
        : [],
    };
  } catch {
    return empty;
  }
}

export function saveMemory(memory: MindMemory): boolean {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(FILE, `${JSON.stringify(memory, null, 2)}\n`, "utf8");
    return true;
  } catch {
    return false;
  }
}
