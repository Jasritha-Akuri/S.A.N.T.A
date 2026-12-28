// S.A.N.T.A Core math skill: safe arithmetic with a small parser written for this app.

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "";
  if (Number.isInteger(n)) return String(n);
  const rounded = Number(n.toFixed(6));
  return String(rounded);
}

function evaluate(expression: string): number | null {
  let pos = 0;
  const src = expression.replace(/\s+/g, "");

  function peek(): string {
    return src[pos] || "";
  }

  function parseNumber(): number | null {
    const match = /^\d+(?:\.\d+)?|^\.\d+/.exec(src.slice(pos));
    if (!match) return null;
    pos += match[0].length;
    return Number(match[0]);
  }

  function parsePrimary(): number | null {
    if (peek() === "(") {
      pos++;
      const value = parseExpr();
      if (value === null || peek() !== ")") return null;
      pos++;
      return value;
    }
    if (peek() === "-") {
      pos++;
      const value = parsePrimary();
      return value === null ? null : -value;
    }
    if (peek() === "+") {
      pos++;
      return parsePrimary();
    }
    return parseNumber();
  }

  function parsePower(): number | null {
    const base = parsePrimary();
    if (base === null) return null;
    if (peek() === "^") {
      pos++;
      const exponent = parsePower();
      if (exponent === null) return null;
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseTerm(): number | null {
    let value = parsePower();
    if (value === null) return null;
    while (peek() === "*" || peek() === "/") {
      const op = peek();
      pos++;
      const right = parsePower();
      if (right === null) return null;
      if (op === "/" && right === 0) return null;
      value = op === "*" ? value * right : value / right;
    }
    return value;
  }

  function parseExpr(): number | null {
    let value = parseTerm();
    if (value === null) return null;
    while (peek() === "+" || peek() === "-") {
      const op = peek();
      pos++;
      const right = parseTerm();
      if (right === null) return null;
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }

  if (!src) return null;
  const result = parseExpr();
  if (result === null || pos !== src.length) return null;
  return result;
}

export function tryMath(input: string): string | null {
  let text = String(input || "").toLowerCase().trim();
  if (!text) return null;

  // Square root, in word form.
  const sqrt = /(?:square root of|sqrt of|sqrt|root of)\s*(\d+(?:\.\d+)?)/.exec(text);
  if (sqrt) {
    const n = Number(sqrt[1]);
    if (Number.isFinite(n) && n >= 0) return `The square root of ${sqrt[1]} is ${formatNumber(Math.sqrt(n))}.`;
  }

  // Percentage, in word form.
  const pct = /(\d+(?:\.\d+)?)\s*(?:%|percent)\s*of\s*(\d+(?:\.\d+)?)/.exec(text);
  if (pct) {
    const value = (Number(pct[1]) / 100) * Number(pct[2]);
    return `${pct[1]} percent of ${pct[2]} is ${formatNumber(value)}.`;
  }

  // Strip common question words.
  text = text
    .replace(/^(?:hey |ok |okay |santa[,\s]+|please )+/i, "")
    .replace(/^(?:what is|what's|whats|how much is|how much|calculate|compute|solve|find|tell me|answer)\s+/i, "")
    .replace(/^(?:the value of|the answer to|the result of)\s+/i, "")
    .replace(/[?=]+\s*$/, "")
    .trim();

  // Word operators.
  text = text
    .replace(/\bmultiplied by\b/g, "*")
    .replace(/\bdivided by\b/g, "/")
    .replace(/\btimes\b/g, "*")
    .replace(/\bplus\b/g, "+")
    .replace(/\bminus\b/g, "-")
    .replace(/\bto the power of\b/g, "^")
    .replace(/\bsquared\b/g, "^2")
    .replace(/\bcubed\b/g, "^3")
    .replace(/\bpercent of\b/g, "% of ")
    .replace(/[×x]/g, "*")
    .replace(/[÷]/g, "/")
    .replace(/[−–]/g, "-")
    .replace(/,/g, "");
  text = text.replace(/(\d)\s*%\s*of\s*(\d)/g, "$1% of $2").replace(/\s+/g, "");

  // Plain numbers alone are not a math question.
  if (!/^[0-9+\-*/^().%]+$/.test(text)) return null;
  if (!/[+\-*/^]|%/.test(text)) return null;

  // Turn "25% of 200" into "25/100*200".
  const pctInline = /^(\d+(?:\.\d+)?)%of(\d+(?:\.\d+)?)$/.exec(text);
  if (pctInline) {
    const value = (Number(pctInline[1]) / 100) * Number(pctInline[2]);
    return `${pctInline[1]} percent of ${pctInline[2]} is ${formatNumber(value)}.`;
  }
  text = text.replace(/%/g, "/100");

  const result = evaluate(text);
  if (result === null) return null;
  const pretty = formatNumber(result);
  if (!pretty) return null;
  return `The answer is ${pretty}.`;
}
