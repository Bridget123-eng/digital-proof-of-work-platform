// "Portfolio completeness" metric (guide 3.17): exact numerator / denominator.
export const COMPLETENESS_CHECKS = [
  ["bio", "Write a short bio (30+ characters)", (p) => String(p?.bio || "").trim().length >= 30],
  ["skills", "List at least 3 skills", (p) => (p?.skills || []).filter(Boolean).length >= 3],
  ["github", "Add your GitHub profile link", (p) => Boolean(String(p?.githubLink || "").trim())],
  ["degree", "Add your degree or programme", (p) => Boolean(String(p?.degree || "").trim())],
  ["education", "Add at least one education entry", (p) => (p?.education || []).length >= 1],
  ["evidence", "Submit at least one evidence item", (p, ctx) => (ctx?.projectCount || 0) >= 1],
];

export const portfolioCompleteness = (portfolio, ctx = {}) => {
  const results = COMPLETENESS_CHECKS.map(([key, label, test]) => ({ key, label, done: Boolean(test(portfolio, ctx)) }));
  const done = results.filter((r) => r.done).length;
  return {
    percent: Math.round((done / results.length) * 100),
    numerator: done,
    denominator: results.length,
    missing: results.filter((r) => !r.done).map((r) => r.label),
  };
};
