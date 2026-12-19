import type { EnvEntry, ParsedEnv } from "./parse.ts";

export interface ValidationIssue {
  key: string;
  line: number;
  message: string;
}

const URL_KEY = /(^|_)(URL|URI|ENDPOINT|ORIGIN)$/i;
const PORT_KEY = /(^|_)PORT$/i;
const BOOLEAN_KEY = /(^|_)(ENABLED|DEBUG|BOOL|FLAG|VERBOSE|PROD|PRODUCTION|DEV|TEST|CI)$/i;

export function validateEntry(entry: EnvEntry): string[] {
  const messages: string[] = [];
  const value = entry.value;

  if (value === "") messages.push("value is empty");

  if (entry.quote === null && entry.rawValue !== entry.rawValue.trim()) {
    messages.push("value has surrounding spaces that most loaders trim");
  }
  if (entry.quote === null && /\s/.test(value)) {
    messages.push("unquoted value contains spaces; some loaders split on them");
  }
  if (URL_KEY.test(entry.key) && value !== "" && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    messages.push(`not a URL: "${value}"`);
  }
  if (PORT_KEY.test(entry.key) && value !== "") {
    const port = Number(value);
    if (!/^\d+$/.test(value) || !Number.isInteger(port) || port < 1 || port > 65535) {
      messages.push(`not a port (1-65535): "${value}"`);
    }
  }
  if (BOOLEAN_KEY.test(entry.key) && value !== "" && !/^(true|false|1|0|yes|no|on|off)$/i.test(value)) {
    messages.push(`not a boolean: "${value}"`);
  }

  return messages;
}

export function validateEnv(parsed: ParsedEnv): ValidationIssue[] {
  return parsed.entries.flatMap((entry) => validateEntry(entry).map((message) => ({ key: entry.key, line: entry.line, message })));
}
