// S.A.N.T.A Core trainer.
// Builds data/knowledge-base.json from open datasets, so our own AI can answer
// from a much larger knowledge base. No outside AI service is used at runtime.
//
// Usage:
//   bun run tools/train.ts                  train from data/datasets/*
//   bun run tools/train.ts file.jsonl ...   train from given files
//   bun run tools/train.ts --wiki 4000      also fetch Simple English Wikipedia intros
//   bun run tools/train.ts --wiki 4000 file.json
//
// Supported dataset files: .json, .jsonl, .csv, .txt
//   { "question": "...", "answer": "..." }  (or q/a, or title/extract)
//   CSV with a header row: question,answer
//   TXT lines: "question = answer" or "Q: question | A: answer"
//
// The Wikipedia option uses the open Simple English Wikipedia API (CC BY-SA 4.0).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const DATA_DIR = join(ROOT, "data");
const DATASETS_DIR = join(DATA_DIR, "datasets");
const OUT = join(DATA_DIR, "knowledge-base.json");

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "can", "could", "did", "do", "does",
  "for", "from", "get", "give", "had", "has", "have", "hello", "hey", "hi", "how", "i", "if",
  "in", "is", "it", "its", "just", "me", "my", "of", "on", "or", "our", "please", "santa",
  "say", "she", "so", "some", "tell", "that", "the", "their", "them", "then", "there", "these",
  "they", "this", "to", "us", "was", "we", "were", "what", "when", "where", "which", "who",
  "why", "will", "with", "would", "you", "your", "about", "know", "want", "need", "much",
  "many", "very", "really", "ok", "okay",
]);

interface Fact {
  keywords: string[];
  answer: string;
}

function words(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w.length > 1);
}

function keysFrom(text: string, limit = 30): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const w of words(text)) {
    if (STOP_WORDS.has(w) || seen.has(w)) continue;
    seen.add(w);
    out.push(w);
    if (out.length >= limit) break;
  }
  return out;
}

function clean(text: unknown): string {
  return String(text ?? "")
    .replace(/\\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shortAnswer(text: string, max = 480): string {
  const t = clean(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return (end > max * 0.5 ? cut.slice(0, end + 1) : cut.trimEnd() + "...").trim();
}

function pushFact(out: Fact[], question: string, answer: string, extraKeys = "") {
  const a = shortAnswer(answer);
  if (a.length < 8) return;
  const keywords = keysFrom(`${question} ${extraKeys}`, 30);
  if (!keywords.length) return;
  out.push({ keywords, answer: a });
}

function pickField(item: any, names: string[]): string {
  const keys = Object.keys(item || {});
  for (const name of names) {
    if (typeof item[name] === "string") return item[name];
    const key = keys.find((k) => k.toLowerCase() === name);
    if (key && typeof item[key] === "string") return item[key];
  }
  return "";
}

function fromObject(item: any, out: Fact[]) {
  if (!item || typeof item !== "object") return;
  const question = pickField(item, ["question", "q", "title", "name", "prompt"]);
  const answer = pickField(item, ["answer", "a", "extract", "text", "content", "response"]);
  if (question && answer) pushFact(out, clean(question), clean(answer));
}

function fromJson(text: string, out: Fact[]) {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : Array.isArray(data?.facts) ? data.facts : Array.isArray(data?.data) ? data.data : [];
  for (const item of list) fromObject(item, out);
}

function fromJsonl(text: string, out: Fact[]) {
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try {
      fromObject(JSON.parse(t), out);
    } catch {
      // ignore bad line
    }
  }
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      cells.push(cur);
      cur = "";
    } else cur += ch;
  }
  cells.push(cur);
  return cells;
}

function fromCsv(text: string, out: Fact[]) {
  const rows = text.split(/\r?\n/).filter((l) => l.trim());
  if (!rows.length) return;
  const head = parseCsvLine(rows[0]).map((h) => h.trim().toLowerCase());
  const qCol = head.findIndex((h) => /question|^q$|title|name|prompt/.test(h));
  const aCol = head.findIndex((h) => /answer|^a$|extract|text|content|response/.test(h));
  if (qCol < 0 || aCol < 0) return;
  for (let i = 1; i < rows.length; i++) {
    const cells = parseCsvLine(rows[i]);
    if (cells[qCol] && cells[aCol]) pushFact(out, clean(cells[qCol]), clean(cells[aCol]));
  }
}

function fromTxt(text: string, out: Fact[]) {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let m = /^(.+?)\s*=\s*(.+)$/.exec(line);
    if (m) {
      pushFact(out, clean(m[1]), clean(m[2]));
      continue;
    }
    m = /^q:\s*(.+?)\s*\|\s*a:\s*(.+)$/i.exec(line);
    if (m) {
      pushFact(out, clean(m[1]), clean(m[2]));
      continue;
    }
    // A plain sentence: use its first words as keys.
    pushFact(out, line, line);
  }
}

function ingestFile(path: string, out: Fact[]) {
  if (!existsSync(path)) {
    console.warn(`Skip missing file: ${path}`);
    return;
  }
  const text = readFileSync(path, "utf8");
  const ext = extname(path).toLowerCase();
  try {
    if (ext === ".json") fromJson(text, out);
    else if (ext === ".jsonl" || ext === ".ndjson") fromJsonl(text, out);
    else if (ext === ".csv" || ext === ".tsv") fromCsv(text, out);
    else fromTxt(text, out);
  } catch (error) {
    console.warn(`Could not read ${path}: ${(error as Error).message}`);
  }
}

/* ---- open dataset: Simple English Wikipedia article intros (CC BY-SA 4.0) ---- */

async function fetchWiki(target: number, out: Fact[]) {
  if (target <= 0) return;
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const perLetter = Math.max(20, Math.ceil(target / letters.length / 50) * 50);
  const api = "https://simple.wikipedia.org/w/api.php";
  let added = 0;
  let requests = 0;

  for (const letter of letters) {
    if (added >= target) break;
    let cont = "";
    let got = 0;
    while (got < perLetter && added < target) {
      const params = new URLSearchParams({
        action: "query",
        format: "json",
        generator: "allpages",
        gapnamespace: "0",
        gaplimit: "50",
        gapfrom: letter,
        prop: "extracts",
        exintro: "1",
        explaintext: "1",
        exlimit: "max",
        redirects: "1",
      });
      if (cont) params.set("gapcontinue", cont);
      let data: any;
      try {
        const res = await fetch(`${api}?${params.toString()}`, {
          headers: { "User-Agent": "SANTA-Core-Trainer/1.0 (local app; offline chatbot dataset)" },
        });
        if (!res.ok) break;
        data = await res.json();
      } catch {
        break;
      }
      requests++;
      const pages = Object.values(data?.query?.pages || {}) as any[];
      for (const page of pages) {
        const title = clean(page?.title);
        const extract = clean(page?.extract);
        if (!title || extract.length < 60) continue;
        if (/may refer to:|can mean:|is a disambiguation/i.test(extract)) continue;
        if (got >= perLetter) break;
        const firstSentence = extract.split(/(?<=[.!?])\s+/)[0] || extract;
        // Title words are the main keys. Add a few intro words for topic words like "capital".
        pushFact(out, title, extract, firstSentence.slice(0, 160));
        got++;
        added++;
        if (added >= target) break;
      }
      const next = data?.continue?.gapcontinue;
      if (!next || next === cont) break;
      cont = next;
      if (requests % 10 === 0) console.log(`  fetched ${added} articles so far...`);
      await new Promise((r) => setTimeout(r, 120));
    }
  }
  console.log(`Fetched ${added} Simple English Wikipedia articles (CC BY-SA 4.0).`);
}

/* ---- main ---- */

async function main() {
  const args = process.argv.slice(2);
  let wikiCount = 0;
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--wiki") {
      wikiCount = Number(args[++i] || 0) || 0;
    } else if (a === "--help" || a === "-h") {
      console.log("Usage: bun run tools/train.ts [--wiki N] [dataset files...]");
      return;
    } else files.push(a);
  }

  const facts: Fact[] = [];
  if (!files.length && existsSync(DATASETS_DIR)) {
    for (const name of readdirSync(DATASETS_DIR).sort()) {
      files.push(join(DATASETS_DIR, name));
    }
  }
  for (const file of files) ingestFile(file, facts);
  if (wikiCount > 0) await fetchWiki(wikiCount, facts);

  // Keep the last copy of duplicate answers, in insertion order.
  const dedup = new Map<string, Fact>();
  for (const f of facts) {
    const key = f.answer.toLowerCase().slice(0, 180);
    dedup.set(key, f);
  }
  const finalFacts = [...dedup.values()];
  if (!finalFacts.length) {
    console.log("No facts were found. Put dataset files in data/datasets/ or pass a file path.");
    return;
  }

  mkdirSync(DATA_DIR, { recursive: true });
  const payload = {
    name: "S.A.N.T.A Core knowledge base",
    created: new Date().toISOString(),
    count: finalFacts.length,
    sources: [
      "Our own corpus (src/mind/corpus.ts)",
      ...(files.length ? files.map((f) => f.replace(ROOT, "").replace(/\\/g, "/")) : []),
      ...(wikiCount > 0 ? ["Simple English Wikipedia intros (CC BY-SA 4.0, simple.wikipedia.org)"] : []),
    ],
    facts: finalFacts,
  };
  writeFileSync(OUT, JSON.stringify(payload), "utf8");
  console.log(`Trained S.A.N.T.A Core on ${finalFacts.length} facts.`);
  console.log(`Saved: ${OUT}`);
}

main().catch((error) => {
  console.error("Training failed:", error?.message || error);
  process.exit(1);
});
