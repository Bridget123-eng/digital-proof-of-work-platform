import "./setup.js";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createCsrfToken, csrfCookieName, sessionCookieName } from "../src/middleware/sessionCookies.js";

export const startApp = async () => {
  // Load every model BEFORE faking the connection state (models compile against a real, closed connection).
  const { default: app } = await import("../src/app.js");
  // Pretend the DB is connected so the API layer is exercised; models are mocked per test.
  Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, { token, body, headers = {} } = {}) => {
    const csrf = path.includes("/auth/") ? createCsrfToken() : "";
    const res = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(csrf ? { Cookie: `${sessionCookieName()}=test-session; ${csrfCookieName}=${csrf}`, "X-CSRF-Token": csrf } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, headers: res.headers, json };
  };
  return { server, call, close: () => new Promise((r) => server.close(r)) };
};

export const tokenFor = (id, extra = {}) => jwt.sign({ id, ...extra }, process.env.JWT_SECRET, { expiresIn: "1h" });

export const fakeUser = (role, overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  name: `${role} user`,
  email: `${role}@example.com`,
  role,
  status: "active",
  emailVerified: true,
  ...overrides,
});
