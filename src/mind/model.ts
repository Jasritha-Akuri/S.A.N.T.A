// S.A.N.T.A Core word-memory model: a small TF-IDF retrieval model trained on our own corpus.
import { STOP_WORDS, type Fact } from "./corpus";

export function words(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

function variants(word: string): string[] {
  const out = [word];
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) out.push(word.slice(0, -1));
  if (word.length > 4 && word.endsWith("ing")) out.push(word.slice(0, -3));
  if (word.length > 3 && word.endsWith("ed")) out.push(word.slice(0, -2));
  return out;
}

export class WordMemory {
  private docs: { keys: Set<string>; answer: string }[] = [];
  private idf = new Map<string, number>();

  constructor(facts: Fact[]) {
    const df = new Map<string, number>();
    for (const fact of facts) {
      const keys = new Set<string>();
      for (const kw of fact.keywords) {
        for (const w of words(kw)) for (const v of variants(w)) keys.add(v);
      }
      for (const key of keys) df.set(key, (df.get(key) || 0) + 1);
      this.docs.push({ keys, answer: fact.answer });
    }
    const total = facts.length + 1;
    for (const [key, count] of df) this.idf.set(key, Math.log(total / (count + 1)) + 1);
  }

  search(text: string): { answer: string; score: number } | null {
    const raw = words(text).filter((w) => !STOP_WORDS.has(w) && w.length > 1);
    if (!raw.length) return null;

    // A query word matches if any variant of it is a key in the fact.
    const queryVariants = raw.map((w) => variants(w).filter((v) => this.idf.has(v)));
    const queryWeight = queryVariants.reduce((sum, list) => {
      const best = list.reduce((m, v) => Math.max(m, this.idf.get(v) || 0), 0);
      return sum + (best || 1);
    }, 0);

    let best: { answer: string; score: number } | null = null;
    for (const doc of this.docs) {
      let matched = 0;
      let score = 0;
      for (const list of queryVariants) {
        let hit = 0;
        for (const v of list) if (doc.keys.has(v)) hit = Math.max(hit, this.idf.get(v) || 0);
        if (hit > 0) {
          matched++;
          score += hit;
        }
      }
      if (matched === 0) continue;
      const coverage = score / queryWeight;
      // Every key idea of the question must hit, and the hit must be strong.
      if (coverage < 0.62) continue;
      if (!best || coverage > best.score) best = { answer: doc.answer, score: coverage };
    }
    return best;
  }
}
