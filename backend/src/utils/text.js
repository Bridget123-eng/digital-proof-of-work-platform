export const normalizeText = (value, maxLength = 5000) =>
  String(value ?? "")
    .trim()
    .slice(0, maxLength);

export const normalizeStringList = (value, maxItems = 20, maxLength = 120) => {
  const source = Array.isArray(value)
    ? value
    : String(value ?? "")
        .split(",")
        .map((item) => item.trim());

  return [
    ...new Set(
      source
        .map((item) => String(item ?? "").trim())
        .filter(Boolean)
        .map((item) => item.slice(0, maxLength))
    ),
  ].slice(0, maxItems);
};

// Escape user input before putting it in a RegExp (prevents ReDoS / regex injection).
export const escapeRegex = (value) => String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Query-string values can be arrays or objects (?skill[$ne]=x). Only accept strings.
export const queryString = (value, maxLength = 200) =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : "";

export const titleKey = (title) =>
  String(title ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export const clampInt = (value, { min, max, fallback }) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
};

// Only http(s) URLs are ever stored. Blocks javascript:, data:, file: etc. (stored-XSS via href).
export const safeUrl = (value, maxLength = 500) => {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > maxLength) return "";
  try {
    const parsed = new URL(raw);
    if (!["http:", "https:"].includes(parsed.protocol)) return "";
    if (parsed.username || parsed.password) return ""; // no credentials in links
    return parsed.toString();
  } catch {
    return "";
  }
};
