// Lifecycle rules for verification (guide: "lifecycle transitions" must be unit-tested).
export const STATUSES = ["draft", "pending", "in_review", "verified", "rejected", "changes_requested"];

const REVIEWER_TRANSITIONS = {
  draft: [],
  pending: ["in_review", "verified", "rejected", "changes_requested"],
  in_review: ["verified", "rejected", "changes_requested", "pending"],
  changes_requested: ["rejected"], // otherwise waits for the student to resubmit
  rejected: ["in_review"], // appeal / correction reopened by a verifier
  verified: ["in_review"], // a verified item can be reopened, never silently overwritten
};

const NOTE_REQUIRED = new Set(["rejected", "changes_requested"]);
export const MIN_NOTE_LENGTH = 10;

export const canReviewerTransition = (from, to) => (REVIEWER_TRANSITIONS[from] || []).includes(to);

export const noteRequiredFor = (status) => NOTE_REQUIRED.has(status);

// Student correction / appeal path.
export const canStudentResubmit = (status) => ["rejected", "changes_requested"].includes(status);

export const validateReviewInput = ({ from, to, note }) => {
  const errors = [];
  if (!STATUSES.includes(to) || to === "draft") errors.push("Choose a valid review decision.");
  else if (from === to) errors.push(`The evidence is already ${to.replace("_", " ")}.`);
  else if (!canReviewerTransition(from, to)) {
    errors.push(`A ${from.replace("_", " ")} item cannot be moved to ${to.replace("_", " ")}.`);
  }
  if (noteRequiredFor(to) && String(note || "").trim().length < MIN_NOTE_LENGTH) {
    errors.push(`A review note of at least ${MIN_NOTE_LENGTH} characters is required to ${to.replace("_", " ")} evidence.`);
  }
  return errors;
};
