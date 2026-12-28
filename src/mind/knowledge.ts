// S.A.N.T.A Core trained knowledge: facts learned offline from open datasets.
// The trainer (tools/train.ts) writes data/knowledge-base.json. This file loads it.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../config";
import type { Fact } from "./corpus";

const FILE = join(ROOT, "data", "knowledge-base.json");

let cached: { mtime: number; facts: Fact[] } = { mtime: -1, facts: [] };

export function knowledgePath(): string {
  return FILE;
}

export function loadKnowledge(): Fact[] {
  try {
    if (!existsSync(FILE)) return [];
    const mtime = statSync(FILE).mtimeMs;
    if (mtime === cached.mtime) return cached.facts;
    const data = JSON.parse(readFileSync(FILE, "utf8"));
    const list = Array.isArray(data) ? data : data?.facts;
    const facts: Fact[] = Array.isArray(list)
      ? list
          .filter((item: any) => item && Array.isArray(item.keywords) && typeof item.answer === "string")
          .map((item: any) => ({
            keywords: item.keywords.filter((k: unknown) => typeof k === "string").slice(0, 40),
            answer: String(item.answer).slice(0, 1200),
          }))
      : [];
    cached = { mtime, facts };
    return facts;
  } catch {
    return [];
  }
}
