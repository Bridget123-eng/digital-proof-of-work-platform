// Remove personal / secret data before anything is sent to an external model (guide 3.15.2 step 2).
const PATTERNS = [
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
  [/\b(?:\+?\d[\s().-]?){9,15}\b/g, "[phone]"],
  [/\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}\b/g, "[token]"],
  [/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[token]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[token]"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, "[token]"],
  [/\b(?:password|passwd|secret|api[_-]?key)\s*[:=]\s*\S+/gi, "[secret]"],
  [/https?:\/\/[^\s/@]+:[^\s/@]+@\S+/g, "[url-with-credentials]"],
];

export const redactText = (value = "") => PATTERNS.reduce((text, [pattern, label]) => text.replace(pattern, label), String(value));
