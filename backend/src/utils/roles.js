// Single source of truth for roles.
// Guide roles: Student, Verifier, Recruiter, Administrator.
// Internally the Verifier role is stored as "reviewer" (kept for backward
// compatibility with existing data and the frontend) and "administrator" is
// stored as "admin". "mentor" is a read-only extra role created by admins only.
export const ROLE_ALIASES = Object.freeze({
  administrator: "admin",
  verifier: "reviewer",
});

export const ALL_ROLES = Object.freeze([
  "student",
  "verifier",
  "reviewer",
  "recruiter",
  "mentor",
  "admin",
  "administrator",
]);

// Public registration always creates a student account. Recruiter access is granted
// only after an administrator approves a supporting-document application.
export const SELF_SIGNUP_ROLES = Object.freeze(["student"]);

export const normalizeRole = (role = "student") => {
  const key = String(role || "").trim().toLowerCase();
  return ROLE_ALIASES[key] || key;
};

export const isValidRole = (role) => ALL_ROLES.includes(String(role || "").trim().toLowerCase());

export const hasAnyRole = (userRole, allowedRoles = []) => {
  const current = normalizeRole(userRole);
  return allowedRoles.map(normalizeRole).includes(current);
};
