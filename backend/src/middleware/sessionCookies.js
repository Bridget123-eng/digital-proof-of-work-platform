import crypto from "node:crypto";
import generateToken from "../utils/generateToken.js";

const isProduction = () => process.env.NODE_ENV === "production";
export const sessionCookieName = () => isProduction() ? "__Host-workcreda_session" : "workcreda_session";
export const csrfCookieName = "workcreda_csrf";

const sessionOptions = () => ({
  httpOnly: true,
  secure: isProduction(),
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

export const issueSessionCookie = (res, user) => {
  res.cookie(sessionCookieName(), generateToken(user._id), sessionOptions());
  issueCsrfCookie(res);
};

export const clearSessionCookie = (res) => {
  const options = sessionOptions();
  delete options.maxAge;
  res.clearCookie(sessionCookieName(), options);
};

const csrfSignature = (nonce) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(`csrf:${nonce}`).digest("base64url");

export const createCsrfToken = () => {
  const nonce = crypto.randomBytes(32).toString("base64url");
  return `${nonce}.${csrfSignature(nonce)}`;
};

export const issueCsrfCookie = (res) => {
  const token = createCsrfToken();
  res.cookie(csrfCookieName, token, {
    httpOnly: false,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
};

const parseCookies = (header = "") => Object.fromEntries(
  String(header).split(";").map((part) => {
    const separator = part.indexOf("=");
    if (separator < 0) return ["", ""];
    const key = part.slice(0, separator).trim();
    try { return [key, decodeURIComponent(part.slice(separator + 1).trim())]; } catch { return [key, ""]; }
  }).filter(([key]) => key)
);

const safeEqual = (left, right) => {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export const csrfProtection = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const cookies = parseCookies(req.headers.cookie);
  const requiresCsrf = Boolean(cookies[sessionCookieName()]) || req.path.includes("/auth/");
  if (!requiresCsrf) return next(); // stateless bearer clients do not use ambient browser credentials.

  const cookieToken = cookies[csrfCookieName];
  const headerToken = String(req.headers["x-csrf-token"] || "");
  const [nonce, signature, extra] = String(cookieToken || "").split(".");
  if (!nonce || !signature || extra || !safeEqual(cookieToken, headerToken) || !safeEqual(signature, csrfSignature(nonce))) {
    return res.status(403).json({ message: "Request security check failed. Refresh the page and try again." });
  }
  return next();
};

export const readSessionToken = (req) => {
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[sessionCookieName()];
  if (cookieToken) return cookieToken;
  const authorization = req.headers.authorization || "";
  return authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
};
