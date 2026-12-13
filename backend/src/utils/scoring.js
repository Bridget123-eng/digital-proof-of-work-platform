// Deterministic, explainable evidence scoring (guide 3.14).
// Weights are the guide's *example* weights (15/30/25/20/10) and are configurable below.
// Every component stores its raw score, weight, points and a human-readable explanation.
import { safeUrl } from "./text.js";

export const SCORING_VERSION = "scoring-v1";

export const WEIGHTS = Object.freeze({
  completeness: 15,
  core_relevance: 30,
  evidence_strength: 25,
  fit: 20,
  trust_recency: 10,
});

const LABELS = {
  completeness: "Profile / input completeness",
  core_relevance: "Core eligibility & relevance",
  evidence_strength: "Evidence & quality strength",
  fit: "Compatibility & fit",
  trust_recency: "Trust & recency",
};

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const wordCount = (text = "") => String(text).trim().split(/\s+/).filter(Boolean).length;
const monthsSince = (date) => {
  const t = new Date(date).getTime();
  return Number.isFinite(t) ? (Date.now() - t) / (1000 * 60 * 60 * 24 * 30.44) : Infinity;
};

const component = (key, raw, explanation) => {
  const score = Math.round(clamp01(raw) * 100) / 100;
  return {
    key,
    label: LABELS[key],
    weight: WEIGHTS[key],
    score,
    points: Math.round(score * WEIGHTS[key] * 10) / 10,
    explanation,
  };
};

/**
 * @param {object} project   { title, description, skills, githubLink, liveLink, proofFiles, certificates, evidenceType }
 * @param {object} context   { githubData, ownerMatches (true|false|null), duplicateRepoByOthers (n), declaredGithub }
 */
export const scoreEvidence = (project = {}, context = {}) => {
  const {
    title = "",
    description = "",
    skills = [],
    githubLink = "",
    liveLink = "",
    proofFiles = [],
    certificates = [],
    evidenceType = "repository",
  } = project;
  const { githubData = null, ownerMatches = null, duplicateRepoByOthers = 0 } = context;

  const words = wordCount(description);
  const skillCount = skills.filter(Boolean).length;
  const hasRepo = Boolean(safeUrl(githubLink));
  const hasLive = Boolean(safeUrl(liveLink));
  const proofCount = proofFiles.filter((f) => safeUrl(typeof f === "string" ? f : f?.url)).length;
  const certCount = certificates.filter((c) => c?.title && (safeUrl(c?.fileUrl) || safeUrl(c?.imageUrl))).length;

  const strengths = [];
  const risks = [];

  // 1. Completeness (15)
  const completenessChecks = [
    title.trim().length >= 6,
    clamp01(words / 35),
    clamp01(skillCount / 3),
    Boolean(evidenceType),
    hasRepo || hasLive || proofCount > 0 || certCount > 0,
  ].map(Number);
  const completeness = completenessChecks.reduce((a, b) => a + b, 0) / completenessChecks.length;
  if (words >= 35) strengths.push("Detailed project description");
  else risks.push("Description should explain the problem, approach, and outcome (aim for 35+ words)");
  if (skillCount >= 3) strengths.push("Multiple technical skills listed");
  else risks.push("Add at least three relevant skills");

  // 2. Core relevance (30) — mandatory requirements for the chosen evidence type
  let relevance = 0;
  let relevanceNote = "";
  if (evidenceType === "repository") {
    relevance = (hasRepo ? 0.5 : 0) + (githubData ? 0.3 : 0) + 0.2 * clamp01(words / 35);
    relevanceNote = hasRepo
      ? githubData
        ? "Repository link is valid and was found on GitHub."
        : "Repository link is present but GitHub could not confirm it (private repo, typo, or GitHub unavailable)."
      : "A repository evidence item needs a valid GitHub link.";
    if (hasRepo && !githubData) risks.push("GitHub could not confirm the repository — a verifier must check it manually");
  } else if (evidenceType === "certificate") {
    relevance = 0.7 * clamp01(certCount / 1) + 0.3 * clamp01(words / 20);
    relevanceNote = certCount ? "Certificate with title and file link provided." : "A certificate item needs a titled certificate with a file link.";
  } else if (evidenceType === "live_demo") {
    relevance = (hasLive ? 0.7 : 0) + 0.3 * clamp01(words / 35);
    relevanceNote = hasLive ? "Live demo link provided." : "A live-demo item needs a working demo link.";
  } else {
    relevance = 0.5 * clamp01(proofCount / 1) + 0.5 * clamp01(words / 60);
    relevanceNote = proofCount ? "Supporting proof provided." : "A case study needs at least one proof file or link.";
  }
  if (hasRepo) strengths.push("Repository link provided");
  else if (evidenceType === "repository") risks.push("Repository URL is missing or invalid");
  if (hasLive) strengths.push("Live demo link provided");

  // 3. Evidence strength (25)
  let strength = 0;
  const activity = githubData?.activity || [];
  const updatedMonths = githubData?.metadata?.updated_at ? monthsSince(githubData.metadata.updated_at) : Infinity;
  if (githubData) {
    strength += activity.length >= 5 ? 0.4 : activity.length >= 1 ? 0.2 : 0;
    strength += Object.keys(githubData.languages || {}).length ? 0.1 : 0;
    strength += updatedMonths <= 12 ? 0.15 : 0;
    if (activity.length >= 5) strengths.push("Repository shows sustained commit activity");
    if (activity.length === 0) risks.push("No visible commit history on the repository");
  } else if (hasRepo) {
    strength += 0.1;
  }
  strength += hasLive ? 0.15 : 0;
  strength += proofCount ? Math.min(0.15, proofCount * 0.05) : 0;
  strength += certCount ? Math.min(0.2, certCount * 0.1) : 0;
  strength += 0.05 * clamp01(words / 80);
  const strengthNote = githubData
    ? `${activity.length} recent commits, ${Object.keys(githubData.languages || {}).length} languages, last push ${Number.isFinite(updatedMonths) ? Math.round(updatedMonths) + " months ago" : "unknown"}.`
    : "No verified GitHub data; score based on submitted links and proof only.";

  // 4. Compatibility / fit (20) — declared skills vs. what the repository actually uses
  let fit;
  let fitNote;
  const repoTerms = new Set(
    [...Object.keys(githubData?.languages || {}), ...(githubData?.metadata?.topics || [])].map((t) => t.toLowerCase())
  );
  if (githubData && repoTerms.size) {
    const matched = skills.filter((s) => repoTerms.has(String(s).toLowerCase()) || [...repoTerms].some((t) => String(s).toLowerCase().includes(t) && t.length > 2));
    fit = clamp01(matched.length / Math.min(Math.max(skillCount, 1), 3));
    fitNote = matched.length
      ? `${matched.length} declared skill(s) match the repository (${matched.slice(0, 3).join(", ")}).`
      : "None of the declared skills match the repository's languages or topics.";
    if (!matched.length && skillCount) risks.push("Declared skills do not match the repository's languages/topics");
  } else {
    fit = clamp01(skillCount / 5) * 0.7;
    fitNote = "No repository data to compare against; fit is estimated from the number of declared skills.";
  }

  // 5. Trust & recency (10)
  let trust = 0.7;
  const trustNotes = [];
  if (ownerMatches === true) { trust += 0.3; trustNotes.push("repository owner matches the student's declared GitHub profile"); strengths.push("Repository owner matches your GitHub profile"); }
  else if (ownerMatches === false) { trust -= 0.5; trustNotes.push("repository owner differs from the student's declared GitHub profile"); risks.push("Repository owner does not match your declared GitHub profile — add proof that you authored it"); }
  else trustNotes.push("authorship could not be checked automatically");
  if (duplicateRepoByOthers > 0) { trust -= 0.5; trustNotes.push("same repository already submitted by another student"); risks.push("This repository was already submitted by another student — flagged for manual review"); }
  if (Number.isFinite(updatedMonths) && updatedMonths > 24) { trust -= 0.2; trustNotes.push("repository inactive for over 24 months"); }
  const trustNote = trustNotes.length ? trustNotes.join("; ") + "." : "No trust issues detected.";

  const components = [
    component("completeness", completeness, `${skillCount} skills, ${words} description words, evidence link ${hasRepo || hasLive || proofCount || certCount ? "present" : "missing"}.`),
    component("core_relevance", relevance, relevanceNote),
    component("evidence_strength", strength, strengthNote),
    component("fit", fit, fitNote),
    component("trust_recency", trust, trustNote),
  ];

  const score = Math.round(components.reduce((sum, c) => sum + c.points, 0));

  return {
    score,
    strengths,
    risks,
    components,
    method: "deterministic",
    version: SCORING_VERSION,
    fallbackUsed: true,
    analyzedAt: new Date(),
    summary:
      score >= 75
        ? "Strong evidence package, ready for human verification."
        : score >= 50
          ? "Evidence is accepted but would benefit from stronger proof before verification."
          : "Evidence is thin — a verifier will likely request changes.",
  };
};

// Backwards-compatible name used by older code/tests.
export const analyzeProject = (project, context) => scoreEvidence(project, context);
