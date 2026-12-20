import path from "node:path";

/** Values that can come from ~/.envdiffrc.json. Flags always win over these. */
export interface Config {
  /** Default for --example. */
  example: string | null;
  /** Keys to leave out of the comparison (--ignore replaces this list when given). */
  ignore: string[];
}

export const CONFIG_FILENAME = ".envdiffrc.json";

const VALID_KEYS = ["example", "ignore"] as const;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export function configPath(home: string): string {
  return path.join(home, CONFIG_FILENAME);
}

/** Parse the config file. Strict on purpose: a typo in a key name should not be silently ignored. */
export function parseConfig(text: string, file: string = CONFIG_FILENAME): Config {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new ConfigError(`${file} is not valid JSON: ${(error as Error).message}`);
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ConfigError(`${file} must contain a JSON object`);
  }

  const record = raw as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!(VALID_KEYS as readonly string[]).includes(key)) {
      throw new ConfigError(`${file}: unknown key "${key}" (expected one of: ${VALID_KEYS.join(", ")})`);
    }
  }

  const example = record.example ?? null;
  if (example !== null && typeof example !== "string") {
    throw new ConfigError(`${file}: "example" must be a string`);
  }

  const ignore = record.ignore ?? [];
  if (!Array.isArray(ignore) || ignore.some((item) => typeof item !== "string")) {
    throw new ConfigError(`${file}: "ignore" must be an array of strings`);
  }

  return { example: example as string | null, ignore: ignore as string[] };
}

/** A missing config file is not an error; an unreadable or invalid one is. */
export function loadConfig(readFile: (file: string) => string, home: string): Config {
  const file = configPath(home);
  let text: string;
  try {
    text = readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { example: null, ignore: [] };
    throw new ConfigError(`cannot read ${file}: ${(error as Error).message}`);
  }
  return parseConfig(text, file);
}
