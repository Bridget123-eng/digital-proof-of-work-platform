import axios from "axios";

const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");
const API = axios.create({ baseURL: API_BASE, withCredentials: true });
let csrfRequest = null;

const readCookie = (name) => {
  if (typeof document === "undefined") return "";
  const entry = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  if (!entry) return "";
  try { return decodeURIComponent(entry.slice(name.length + 1)); } catch { return ""; }
};

const isUnsafeMethod = (method = "get") => !["get", "head", "options"].includes(method.toLowerCase());
const AUTH_ENDPOINTS = ["/auth/login", "/auth/register", "/auth/csrf", "/auth/logout", "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email", "/auth/resend-verification"];
const isAuthEndpoint = (url = "") => AUTH_ENDPOINTS.some((path) => String(url).includes(path)) || String(url).includes("/auth/me");

API.interceptors.request.use(async (config) => {
  if (!isUnsafeMethod(config.method) || typeof document === "undefined") return config;

  let csrfToken = readCookie("workcreda_csrf");
  if (!csrfToken) {
    csrfRequest ||= axios.get(`${API_BASE}/auth/csrf`, { withCredentials: true }).finally(() => { csrfRequest = null; });
    const response = await csrfRequest;
    csrfToken = response.data?.token || readCookie("workcreda_csrf");
  }
  if (csrfToken) config.headers["X-CSRF-Token"] = csrfToken;
  return config;
});

// Expired/revoked cookie session: send the user to sign-in. Public auth failures stay on their form.
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = String(error.config?.url || "");
    if (error.response?.status === 401 && !isAuthEndpoint(url) && typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.assign("/login?expired=1");
    }
    return Promise.reject(error);
  }
);

// Friendly error text plus the request id so support can find the matching server log.
export const getApiErrorMessage = (error, fallback = "Something went wrong. Please try again.") => {
  const data = error?.response?.data;
  const message = data?.message || data?.error?.message || fallback;
  const requestId = data?.requestId || error?.response?.headers?.["x-request-id"];
  return error?.response?.status >= 500 && requestId ? `${message} (ref: ${String(requestId).slice(0, 8)})` : message;
};

export default API;
