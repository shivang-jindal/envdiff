export type Quote = "single" | "double" | null;

export interface EnvEntry {
  key: string;
  value: string;
  line: number;
  quote: Quote;
  /** Text after "=" exactly as written, before trimming. */
  rawValue: string;
}

export interface ParseProblem {
  line: number;
  message: string;
}

export interface ParsedEnv {
  file: string;
  entries: EnvEntry[];
  problems: ParseProblem[];
}

interface ParsedValue {
  value: string;
  quote: Quote;
  problem?: string;
}

export function parseValue(input: string): ParsedValue {
  const text = input.trim();

  if (text.startsWith('"')) {
    let out = "";
    for (let i = 1; i < text.length; i++) {
      const char = text[i];
      if (char === "\\") {
        const next = text[i + 1];
        if (next === "n") { out += "\n"; i++; continue; }
        if (next === "t") { out += "\t"; i++; continue; }
        if (next === "r") { out += "\r"; i++; continue; }
        if (next === '"' || next === "\\") { out += next; i++; continue; }
        out += char;
        continue;
      }
      if (char === '"') {
        const rest = text.slice(i + 1).trim();
        return { value: out, quote: "double", problem: rest && !rest.startsWith("#") ? `unexpected text after closing quote: ${rest}` : undefined };
      }
      out += char;
    }
    return { value: out, quote: "double", problem: "unterminated double quote" };
  }

  if (text.startsWith("'")) {
    const end = text.indexOf("'", 1);
    if (end === -1) return { value: text.slice(1), quote: "single", problem: "unterminated single quote" };
    const rest = text.slice(end + 1).trim();
    return {
      value: text.slice(1, end),
      quote: "single",
      problem: rest && !rest.startsWith("#") ? `unexpected text after closing quote: ${rest}` : undefined,
    };
  }

  // Unquoted: a # preceded by whitespace starts a comment; a bare # stays in the value.
  const comment = /\s#/.exec(text);
  const value = (comment ? text.slice(0, comment.index) : text).trim();
  return { value, quote: null };
}

function shorten(text: string, max = 60): string {
  return text.length <= max ? text : `${text.slice(0, max - 3)}...`;
}

/** Parse dotenv-style text. Never throws: malformed lines become problems. */
export function parseEnv(text: string, file: string): ParsedEnv {
  const entries: EnvEntry[] = [];
  const problems: ParseProblem[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);

  lines.forEach((raw, index) => {
    const line = index + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    let body = trimmed;
    if (/^export\s+/.test(body)) body = body.replace(/^export\s+/, "");

    const eq = body.indexOf("=");
    if (eq === -1) {
      problems.push({ line, message: `not a KEY=VALUE assignment: ${shorten(trimmed)}` });
      return;
    }

    const key = body.slice(0, eq).trim();
    // body was trimmed, so recover trailing whitespace from the original line.
    const trailingSpace = /[ \t]+$/.exec(raw)?.[0] ?? "";
    const rawValue = body.slice(eq + 1) + trailingSpace;
    if (!key) {
      problems.push({ line, message: "assignment has no key" });
      return;
    }
    if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(key)) {
      problems.push({ line, message: `invalid key "${shorten(key, 30)}" (expected letters, digits, _ or .)` });
    }

    const parsed = parseValue(rawValue);
    if (parsed.problem) problems.push({ line, message: `${key}: ${parsed.problem}` });
    entries.push({ key, value: parsed.value, line, quote: parsed.quote, rawValue });
  });

  return { file, entries, problems };
}
