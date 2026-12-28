// S.A.N.T.A Core engine: our own AI. No outside model, no API key.
// It uses our corpus, a word-memory model, skills (math, time, memory, random),
// and a command planner for desktop steps.
import { FACTS, STOP_WORDS } from "./corpus";
import { loadKnowledge } from "./knowledge";
import { WordMemory, words } from "./model";
import { loadMemory, saveMemory } from "./memory";
import { tryMath } from "./math";
import { planCommand } from "./planner";
import type { Plan } from "../ai";
import type { Fact } from "./corpus";

let baseModel: WordMemory | null = null;
let baseFactsRef: Fact[] | null = null;

const INTRO =
  "I am S.A.N.T.A Core, the AI you built in this project. I run on this computer with no API key and no outside AI service.";

const CAPABILITIES =
  "I can answer questions from my own knowledge base and from an open dataset I was trained on, do math, tell the time and date, remember facts you teach me, flip a coin, roll a dice and pick a choice. I can also run desktop steps: open apps and sites, search the web, type text, press keys, click at a point, scroll and wait. To teach me, say: learn: question = answer.";

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function normalizeQuestion(text: string): string {
  return text
    .toLowerCase()
    .replace(/[?!.]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function smallTalk(q: string): string | null {
  if (/^(hi|hii+|hello|hey|heya|yo|namaste|hola|greetings|good (morning|afternoon|evening)|merry christmas|happy new year)\b/.test(q)) {
    const hour = new Date().getHours();
    if (/good morning/.test(q)) return "Good morning. I hope your day is calm and bright. What can I do for you?";
    if (/good evening/.test(q)) return "Good evening. The candles are lit. How can I help you?";
    if (/merry christmas/.test(q)) return "Merry Christmas! May your day be full of warm light and quiet snow.";
    if (/happy new year/.test(q)) return "Happy New Year! I wish you a bright year ahead.";
    if (hour < 12) return pick(["Hello. Good morning. What can I do for you?", "Hi there. I am ready to help. What do you need?"]);
    if (hour < 17) return pick(["Hello. I am here and ready. What can I do for you?", "Hi. Ask me anything, or give me a desktop command."]);
    return pick(["Good evening. What can I do for you?", "Hello. The night is calm. How can I help?"]);
  }
  if (/^(thanks|thank you|thankyou|thx|ty)\b/.test(q)) {
    return pick(["You are welcome. It is a joy to help you.", "Any time. That is what I am here for."]);
  }
  if (/^(bye|goodbye|good night|goodnight|see you|see ya)\b/.test(q)) {
    return "Good night. Sleep well, and call me when you need me.";
  }
  if (/^(how are you|how's it going|how do you feel)\b/.test(q)) {
    return "I am bright and ready. My engine is warm and my memory is clear. How can I help you?";
  }
  if (/^(i love you|you are (great|awesome|smart|the best|amazing)|good job|well done)\b/.test(q)) {
    return "That is kind of you. I am glad to be your assistant.";
  }
  if (/^(sorry|my bad|apologies)\b/.test(q)) {
    return "No need to say sorry. We can try again.";
  }
  return null;
}

function identity(q: string): string | null {
  if (/\b(who are you|what are you|introduce yourself|tell me about yourself)\b/.test(q)) return INTRO;
  if (/\b(your name|what should i call you|what do i call you)\b/.test(q)) {
    return "My name is S.A.N.T.A, which stands for Santa AI.";
  }
  if (/\b(who (made|built|created|designed) you|your (maker|creator|developer|owner))\b/.test(q)) {
    return "You built me. My engine, S.A.N.T.A Core, is written in TypeScript inside this project. I do not use any outside AI service or API key.";
  }
  if (/\b(what can you do|what do you do|your (skills|abilities|features)|how (do|can) i use you)\b/.test(q) || q === "help") {
    return CAPABILITIES;
  }
  if (/\b(api key|api keys|openai|gemini|openrouter|ollama|internet|online|outside ai|external ai)\b/.test(q)) {
    return "No outside service is used. I am S.A.N.T.A Core, our own engine. I do not need an API key, and I do not use OpenAI, Gemini, OpenRouter or Ollama.";
  }
  if (/\b(your (brain|engine|model)|how do you work|how were you made|how (are|were) you built)\b/.test(q)) {
    return "My brain is S.A.N.T.A Core. I have a word-memory model trained on my own corpus, skills for math, time, memory and random choices, and a planner that turns typed commands into desktop steps. All of it is written in this project.";
  }
  if (/\b(are you (human|real|a person)|are you chatgpt|are you ai)\b/.test(q)) {
    return "I am not a human, and I am not ChatGPT. I am S.A.N.T.A Core, a small AI built by you on this computer.";
  }
  if (/\b(teach (me )?how|how (can|do) i teach|how (can|do) i train)\b/.test(q)) {
    return "Teach me with: learn: question = answer. Example: learn: the wifi password hint = snowy owl. You can also open src/mind/corpus.ts and add more facts to my own knowledge base.";
  }
  return null;
}

function timeSkill(q: string): string | null {
  const now = new Date();
  if (/\b(what('s| is)? the time|what time is it|current time|time (is it )?now|tell me the time)\b/.test(q)) {
    return `It is ${formatTime(now)} on this computer.`;
  }
  if (/\b(what('s| is)? (the )?date|what day is it|what day is today|today's date|what is today|tell me the date)\b/.test(q)) {
    return `Today is ${formatDate(now)}.`;
  }
  if (/\b(what|which) (year|month) is (it|this)\b/.test(q)) {
    return `It is ${now.toLocaleDateString("en-US", { month: "long", year: "numeric" })}.`;
  }
  return null;
}

function randomSkill(q: string): string | null {
  if (/\b(flip|toss) (a|one) coin\b|^heads or tails$/.test(q)) {
    return `It is ${Math.random() < 0.5 ? "heads" : "tails"}.`;
  }
  if (/\broll (a |one |the )?(die|dice|d6)\b/.test(q)) {
    return `You rolled a ${1 + Math.floor(Math.random() * 6)}.`;
  }
  const range = /\b(?:random|pick|choose|give me) (?:a )?number (?:between|from) (-?\d+) (?:and|to) (-?\d+)\b/.exec(q);
  if (range) {
    let a = Number(range[1]);
    let b = Number(range[2]);
    if (a > b) [a, b] = [b, a];
    if (b - a > 1_000_000_000) return null;
    return `I pick ${a + Math.floor(Math.random() * (b - a + 1))}.`;
  }
  const choice = /^(?:choose|pick|select|decide)\s+(?:between\s+)?(.+)$/.exec(q);
  if (choice) {
    const parts = choice[1].split(/\s*(?:,|\bor\b)\s*/i).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) return `I choose ${pick(parts)}.`;
  }
  return null;
}

function memorySkill(question: string, q: string): string | null {
  const memory = loadMemory();

  const teach = /^(?:learn|teach(?:\s+you)?)\s*[:\-]?\s*(?:that\s+)?(.+?)\s*(?:=|\bequals\b)\s*(.+)$/i.exec(question.trim());
  if (teach) {
    const newQ = normalizeQuestion(teach[1]);
    const newA = teach[2].trim().slice(0, 1000);
    if (!newQ || !newA) return null;
    memory.learned = memory.learned.filter((item) => normalizeQuestion(item.q) !== newQ);
    memory.learned.push({ q: teach[1].trim().slice(0, 200), a: newA });
    memory.learned = memory.learned.slice(-500);
    const saved = saveMemory(memory);
    return saved
      ? `Learned. If someone asks "${teach[1].trim()}", I will say: ${newA}`
      : "I could not save that fact. Check that the app folder can be written.";
  }

  const nameSet = /^(?:my name is|call me)\s+([A-Za-z][A-Za-z' -]{0,30})$/i.exec(question.trim());
  if (nameSet) {
    const name = nameSet[1].trim().replace(/\s+/g, " ");
    memory.name = name;
    saveMemory(memory);
    return `Nice to meet you, ${name}. I will remember your name on this computer.`;
  }
  if (/\b(what('s| is) my name|do you know my name|who am i)\b/.test(q)) {
    return memory.name
      ? `You are ${memory.name}. You told me your name, and I keep it on this computer.`
      : "I do not know your name yet. Say: my name is ... and I will remember it.";
  }

  if (/^(?:remember|note)(?:\s+that)?\s*[:\-]?\s+(.+)$/i.test(question.trim()) && !/\bwhat do you remember\b/i.test(question)) {
    const note = question.trim().replace(/^(?:remember|note)(?:\s+that)?\s*[:\-]?\s+/i, "").trim().slice(0, 500);
    if (note && memory.notes.length < 50 && !memory.notes.includes(note)) memory.notes.push(note);
    saveMemory(memory);
    return `Noted. I will keep this on this computer: ${note}`;
  }
  if (/\b(what do you remember|what have you learned|your memory|show your memory)\b/.test(q)) {
    const lines: string[] = [];
    if (memory.name) lines.push(`Your name is ${memory.name}.`);
    if (memory.learned.length) lines.push(`I learned ${memory.learned.length} fact(s) from you. The last one is: ${memory.learned[memory.learned.length - 1].q} = ${memory.learned[memory.learned.length - 1].a}`);
    if (memory.notes.length) lines.push(`My notes: ${memory.notes.slice(-5).join(" | ")}`);
    return lines.length ? lines.join(" ") : "My memory is empty for now. Teach me with: learn: question = answer, or say remember that ...";
  }
  if (/^(?:forget everything|clear your memory|forget all|forget everything you learned)\b/.test(q)) {
    saveMemory({ name: "", notes: [], learned: [] });
    return "My memory is clear now. I will start fresh.";
  }
  return null;
}

export function askCore(input: { question: string; history?: string; web?: boolean }): string {
  const question = String(input?.question || "").trim();
  const web = Boolean(input?.web);
  if (!question) return "Ask me something.";
  if (question.length > 4000) return "That message is too long. Keep it under 4000 characters.";
  const q = normalizeQuestion(question);

  if (web && /\b(what can you do|what do you do|how do i use|capabilities|features|help me get started)\b/.test(q)) {
    return "I answer questions from my own knowledge base, do math, tell the time and date, and make simple choices. This web version can chat only. Desktop steps like opening apps work in the S.A.N.T.A desktop app.";
  }
  if (web && /^\s*(learn|teach)\b/i.test(question)) {
    return "Teaching me works in the local desktop app. This web version can chat only.";
  }

  // Skills first, in a fixed order.
  const greeting = smallTalk(q);
  if (greeting) return web ? greeting.replace(/,? or give me a desktop command\.?/i, ".") : greeting;

  const about = identity(q);
  if (about) return web ? about.replace(/\s*I can also run desktop steps:.*$/i, "") : about;

  const memory = memorySkill(question, q);
  if (memory) return memory;

  const time = timeSkill(q);
  if (time) return time;

  const math = tryMath(question);
  if (math) return math;

  const random = randomSkill(q);
  if (random) return random;

  // Word-memory model over our own corpus plus the trained dataset facts.
  // The big model is cached and rebuilt only when the trained file changes.
  const saved = loadMemory();
  const trained = loadKnowledge();
  if (!baseModel || baseFactsRef !== trained) {
    baseModel = new WordMemory([...FACTS, ...trained]);
    baseFactsRef = trained;
  }
  // Facts the user taught are checked first, so they win over the big base.
  const learnedModel = saved.learned.length
    ? new WordMemory(
        saved.learned.map((item) => ({
          keywords: [...new Set(words(item.q).filter((w) => !STOP_WORDS.has(w)))],
          answer: item.a,
        })),
      )
    : null;
  const hit = learnedModel?.search(question) || baseModel.search(question);
  if (hit) return hit.answer;

  // Word-memory can miss very short key phrases (for example "your name").
  const content = words(question).filter((w) => !STOP_WORDS.has(w));
  if (!content.length && !/\b(hi|hello|hey|thanks|bye|help|yes|no)\b/.test(q)) {
    return web
      ? "I am not sure what you mean. Ask a full question, for example: what is machine learning?"
      : "I am not sure what you mean. Ask a full question, or give me a desktop command like: open notepad.";
  }

  if (web) {
    return pick([
      "I do not know that yet. This web version answers from the S.A.N.T.A Core knowledge base. Try asking in a simpler way.",
      "That is outside my knowledge for now. I can answer many general questions, do math, and tell the time.",
      "I am not sure about that one. Try asking in a simpler way.",
    ]);
  }

  return pick([
    "I do not know that yet. My knowledge comes from my own corpus, and I am still small. Teach me with: learn: question = answer. For example: learn: capital of Mars = It has no capital yet.",
    "That is outside my own knowledge for now. You can teach me: learn: question = answer. I can also do math, tell the time, open apps and run desktop steps.",
    "I am not sure about that one. Try asking in a simpler way, or teach me the answer with: learn: question = answer.",
  ]);
}

export function corePlan(command: string): Plan {
  return planCommand(command);
}

export function coreInfo() {
  return {
    name: "S.A.N.T.A Core",
    version: 1,
    facts: FACTS.length + loadKnowledge().length,
  };
}
