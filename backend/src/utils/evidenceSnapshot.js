import crypto from "node:crypto";

const canonicalize = (value) => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
};

export const createEvidenceSnapshot = ({ project, input, githubData, version }) => {
  const capturedAt = new Date();
  const snapshot = {
    title: project.title,
    description: input.description,
    academicCategory: input.academicCategory || "",
    skills: input.skills,
    githubLink: input.githubLink,
    liveLink: input.liveLink,
    proofFiles: input.proofFiles,
    certificates: input.certificates,
    evidenceType: input.evidenceType,
    visibility: input.visibility,
    githubData: githubData || null,
  };
  const digest = crypto.createHash("sha256").update(JSON.stringify(canonicalize(snapshot))).digest("hex");
  return { version, digest, capturedAt, snapshot };
};
