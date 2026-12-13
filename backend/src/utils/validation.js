import { safeUrl } from "./text.js";
import { DEFAULT_ACADEMIC_CATEGORIES, categoryForName } from "./academicCategories.js";

const hasMeaningfulText = (value = "") => String(value || "").trim().length >= 8;
const hasUrl = (value = "") => Boolean(safeUrl(value));

export const MIN_DESCRIPTION_WORDS = 20;
export const MIN_SKILLS = 3;

export const validateProjectPayload = (payload = {}, { academicCategories = DEFAULT_ACADEMIC_CATEGORIES, requireAcademicCategory = false } = {}) => {
  const errors = [];

  const title = String(payload.title || "").trim();
  const description = String(payload.description || "").trim();
  const skills = Array.isArray(payload.skills) ? payload.skills.filter(Boolean) : [];
  const category = categoryForName(payload.academicCategory, academicCategories);
  const githubLink = category?.isComputing || !payload.academicCategory || payload.allowLegacyGithub === true
    ? String(payload.githubLink || "").trim()
    : "";
  const liveLink = String(payload.liveLink || "").trim();
  const proofFiles = Array.isArray(payload.proofFiles) ? payload.proofFiles : [];
  const certificates = Array.isArray(payload.certificates) ? payload.certificates : [];

  if (!hasMeaningfulText(title) || title.length < 6) {
    errors.push("Project title must be at least 6 characters.");
  }

  if (!hasMeaningfulText(description) || description.split(/\s+/).filter(Boolean).length < MIN_DESCRIPTION_WORDS) {
    errors.push("Project description must include at least 20 words and explain the work.");
  }

  if (skills.length < MIN_SKILLS) {
    errors.push("Provide at least three relevant skills.");
  }

  if (requireAcademicCategory && !category) {
    errors.push(payload.academicCategory ? "Choose an academic category from the available list." : "Select your academic category or course.");
  }

  if (payload.evidenceType === "certificate" && !certificates.some((certificate) => String(certificate?.title || "").trim() && hasUrl(certificate?.fileUrl))) {
    errors.push("Add the certificate name and its verification link.");
  }

  const hasEvidenceLink =
    hasUrl(githubLink) ||
    hasUrl(liveLink) ||
    proofFiles.some((file) => hasUrl(typeof file === "string" ? file : file?.url) || Boolean(file?.fileId)) ||
    certificates.some((certificate) => hasUrl(certificate?.fileUrl) || hasUrl(certificate?.imageUrl));

  if (!hasEvidenceLink) {
    errors.push("Submit at least one repository, demo, proof file, or certificate link as evidence.");
  }

  return { valid: errors.length === 0, errors };
};
