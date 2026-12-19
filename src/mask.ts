const SECRET_KEY = /(SECRET|TOKEN|PASSWORD|PASSWD|API_?KEY|PRIVATE|CREDENTIAL|AUTH|COOKIE|SESSION)/i;
const NOT_SECRET_SUFFIX = /(_URL|_URI|_ENDPOINT|_ORIGIN|_HOST|_PORT)$/i;
const SECRET_VALUE = /^(ghp_|gho_|ghs_|github_pat_|sk-|pk_|xox[abp]-|AKIA[0-9A-Z]{16}|eyJ)/;

export function isSecret(key: string, value: string): boolean {
  if (SECRET_VALUE.test(value)) return true;
  return SECRET_KEY.test(key) && !NOT_SECRET_SUFFIX.test(key);
}

function shortHash(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i++) hash = ((hash * 33) ^ value.charCodeAt(i)) >>> 0;
  return hash.toString(16).padStart(8, "0").slice(0, 4);
}

/**
 * Hide secret-looking values. The short hash lets you see whether two masked
 * values are equal without revealing either.
 */
export function maskValue(key: string, value: string): string {
  if (!isSecret(key, value)) return value;
  if (value === "") return "";
  const prefix = value.length >= 12 ? value.slice(0, 2) : "";
  return `${prefix}...[masked ${value.length} chars, ${shortHash(value)}]`;
}
