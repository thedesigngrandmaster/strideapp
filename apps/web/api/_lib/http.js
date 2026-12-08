import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "stride_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export function sendJson(res, status, value) {
  if (res.writableEnded) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(value));
}

export function sendError(res, status, message, code) {
  sendJson(res, status, { error: message, ...(code ? { code } : {}) });
}

export function methodNotAllowed(res, allowed = []) {
  if (allowed.length > 0) res.setHeader("Allow", allowed.join(", "));
  sendError(res, 405, "Method not allowed");
}

export function originFromRequest(req) {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost");
  const forwarded = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwarded || (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

export function requestUrl(req) {
  try {
    return new URL(req.url || "/", originFromRequest(req));
  } catch {
    return new URL("/", originFromRequest(req));
  }
}

export function requestSegments(req, url) {
  const raw = req.query?.route ?? req.query?.path;
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === "string") return raw.split("/").filter(Boolean);
  return url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
}

function assertSize(buffer, limit) {
  if (buffer.length > limit) {
    throw new HttpError(413, "That request is larger than the Stride Cloud limit.", "too_large");
  }
  return buffer;
}

export async function readBuffer(req, limit = 4_400_000) {
  const parsed = req.body;
  if (Buffer.isBuffer(parsed)) return assertSize(parsed, limit);
  if (typeof parsed === "string") return assertSize(Buffer.from(parsed), limit);
  if (parsed !== undefined && parsed !== null && typeof parsed === "object") {
    return assertSize(Buffer.from(JSON.stringify(parsed)), limit);
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limit) {
      throw new HttpError(413, "That request is larger than the Stride Cloud limit.", "too_large");
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req, limit = 4_400_000) {
  const buffer = await readBuffer(req, limit);
  if (buffer.length === 0) {
    throw new HttpError(400, "A JSON request body is required.", "invalid_body");
  }
  try {
    return JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new HttpError(400, "The request body must be valid JSON.", "invalid_body");
  }
}

export function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const cookies = {};
  for (const part of String(header).split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) cookies[name] = decodeURIComponent(value);
  }
  return cookies;
}

export function setCookie(res, req, name, value, options = {}) {
  const secure = options.secure ?? originFromRequest(req).startsWith("https://");
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path || "/"}`,
    `SameSite=${options.sameSite || "Lax"}`,
    `Max-Age=${options.maxAge ?? SESSION_TTL_SECONDS}`,
  ];
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (secure) parts.push("Secure");
  const current = res.getHeader("Set-Cookie");
  const cookies = current ? (Array.isArray(current) ? current : [String(current)]) : [];
  res.setHeader("Set-Cookie", [...cookies, parts.join("; ")]);
}

export function clearCookie(res, req, name) {
  setCookie(res, req, name, "", { maxAge: 0 });
}

export function authSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 24) {
    throw new HttpError(
      500,
      "Stride Cloud is missing its auth secret. Set AUTH_SECRET on the server.",
      "auth_not_configured",
    );
  }
  return secret;
}

export function signToken(payload, ttlSeconds, purpose) {
  const body = {
    ...payload,
    purpose,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const signature = createHmac("sha256", authSecret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyToken(token, purpose) {
  if (!token || typeof token !== "string") return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const expected = createHmac("sha256", authSecret()).update(encoded).digest();
  let actual;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (payload?.purpose !== purpose) return null;
  if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

export function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

export function sameOriginRedirect(raw, origin, fallback = "/today") {
  const value = String(raw || "").trim();
  if (!value) return fallback;
  try {
    if (value.startsWith("/") && !value.startsWith("//")) {
      const parsed = new URL(value, origin);
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    const parsed = new URL(value);
    if (parsed.origin !== origin) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function addQuery(target, key, value) {
  try {
    const url = new URL(target, "https://stride.local");
    url.searchParams.set(key, value);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return target;
  }
}

export function publicUser(account) {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    ...(account.picture ? { picture: account.picture } : {}),
  };
}
