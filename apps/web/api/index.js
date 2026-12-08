import { gunzipSync, gzipSync } from "node:zlib";
import {
  clearCookie,
  HttpError,
  methodNotAllowed,
  normalizeEmail,
  originFromRequest,
  parseCookies,
  publicUser,
  readJson,
  requestSegments,
  requestUrl,
  sameOriginRedirect,
  sendError,
  sendJson,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  setCookie,
  signToken,
  validEmail,
  verifyToken,
} from "./_lib/http.js";
import {
  createPasswordAccount,
  disconnectDrive,
  driveConnected,
  getAccountByEmail,
  getAccountById,
  getSnapshotMeta,
  readSnapshot,
  saveAccount,
  saveDriveToken,
  saveSnapshot,
  upsertGoogleAccount,
  verifyPassword,
} from "./_lib/store.js";
import {
  driveDownload,
  driveFile,
  driveList,
  exchangeGoogleCode,
  googleAuthUrl,
  googleConfigured,
  googleRedirectUri,
  googleUserInfo,
} from "./_lib/google.js";
import { fetchPublicLink } from "./_lib/links.js";

const VERSION = "0.3.0";
const MAX_SNAPSHOT_BYTES = 64 * 1024 * 1024;

function decodeSegment(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function currentAccount(req) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[SESSION_COOKIE], "session");
  if (!payload?.uid || !payload?.email) return null;
  const account = await getAccountById(payload.uid);
  if (!account) return null;
  if (normalizeEmail(account.email) !== normalizeEmail(payload.email)) return null;
  return account;
}

function requireAccount(account) {
  if (!account) {
    throw new HttpError(401, "Sign in to continue.", "unauthorized");
  }
  return account;
}

function setSession(res, req, account) {
  const token = signToken(
    { uid: account.id, email: account.email },
    SESSION_TTL_SECONDS,
    "session",
  );
  setCookie(res, req, SESSION_COOKIE, token, {
    maxAge: SESSION_TTL_SECONDS,
    httpOnly: true,
    sameSite: "Lax",
  });
}

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader("Location", location);
  res.end();
}

function oauthError(req, res, redirectPath, message) {
  const origin = originFromRequest(req);
  const target = new URL(sameOriginRedirect(redirectPath, origin, "/auth/cloud"), origin);
  target.searchParams.set("drive", "error");
  target.searchParams.set("message", message);
  redirect(res, target.toString());
}

function oauthSuccess(req, res, redirectPath) {
  const origin = originFromRequest(req);
  const target = new URL(sameOriginRedirect(redirectPath, origin, "/auth/cloud"), origin);
  target.searchParams.set("drive", "connected");
  redirect(res, target.toString());
}

async function handleRegister(req, res) {
  const body = await readJson(req, 1_000_000);
  const email = normalizeEmail(body.email);
  const name = String(body.name || "").trim();
  const password = String(body.password || "");
  if (!validEmail(email)) {
    throw new HttpError(400, "Enter a valid email address.", "invalid_email");
  }
  if (password.length < 8) {
    throw new HttpError(400, "Use at least 8 characters for your password.", "weak_password");
  }

  const account = await createPasswordAccount(email, name, password);
  setSession(res, req, account);
  sendJson(res, 201, { ok: true, user: publicUser(account) });
}

async function handleLogin(req, res) {
  const body = await readJson(req, 200_000);
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");
  if (!email || !password) {
    throw new HttpError(400, "Enter your email and password.", "invalid_credentials");
  }

  const account = await getAccountByEmail(email);
  if (!account) {
    throw new HttpError(401, "Incorrect email or password.", "invalid_credentials");
  }
  if (!account.passwordHash) {
    throw new HttpError(
      401,
      "This account uses Google sign-in. Continue with Google instead.",
      "google_account",
    );
  }
  if (!verifyPassword(account, password)) {
    throw new HttpError(401, "Incorrect email or password.", "invalid_credentials");
  }

  setSession(res, req, account);
  sendJson(res, 200, { ok: true, user: publicUser(account) });
}

/**
 * Finishes a Google Identity Services popup flow. The browser receives a
 * short-lived access token from Google; this endpoint verifies it with
 * userinfo, creates/links the account, and stores the encrypted Drive grant.
 * It avoids the OAuth redirect URI, which is not available on every host.
 */
async function handleGoogleToken(req, res) {
  if (!googleConfigured()) {
    throw new HttpError(
      503,
      "Google sign-in is not configured on Stride Cloud yet.",
      "google_not_configured",
    );
  }

  const body = await readJson(req, 200_000);
  const accessToken = String(body.access_token || "").trim();
  if (!accessToken) {
    throw new HttpError(400, "Google did not return an access token.", "google_token");
  }

  let info;
  try {
    info = await googleUserInfo(accessToken);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, "Could not verify the Google account.", "google_userinfo");
  }

  const mode = body.mode === "connect" ? "connect" : "signin";
  let account;
  if (mode === "connect") {
    const current = requireAccount(await currentAccount(req));
    account = await saveAccount({
      ...current,
      googleSub: info.subject || current.googleSub,
      picture: info.picture || current.picture,
      provider: current.passwordHash ? "password+google" : "google",
    });
  } else {
    account = await upsertGoogleAccount(info);
  }

  const scope = String(body.scope || "");
  if (scope.includes("drive.readonly")) {
    const requested = Number(body.expires_in);
    const expiresIn =
      Number.isFinite(requested) && requested > 0 ? Math.min(requested, 86_400) : 3600;
    account = await saveDriveToken(account, {
      accessToken,
      refreshToken: "",
      expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
      scope,
      tokenType: String(body.token_type || "Bearer"),
    });
  }

  setSession(res, req, account);
  sendJson(res, 200, {
    ok: true,
    user: publicUser(account),
    driveConnected: driveConnected(account),
  });
}

async function handleGoogleStart(req, res, url) {
  if (!googleConfigured()) {
    throw new HttpError(
      503,
      "Google sign-in is not configured on Stride Cloud yet.",
      "google_not_configured",
    );
  }
  const redirectPath = sameOriginRedirect(
    url.searchParams.get("redirect"),
    originFromRequest(req),
    "/auth/cloud",
  );
  const account = url.searchParams.get("switch") === "1" ? null : await currentAccount(req);
  const state = signToken(
    {
      redirect: redirectPath,
      ...(account ? { uid: account.id, email: account.email } : {}),
    },
    600,
    "oauth",
  );
  redirect(res, googleAuthUrl(req, state));
}

async function handleGoogleCallback(req, res, url) {
  const stateParam = url.searchParams.get("state");
  const state = stateParam ? verifyToken(stateParam, "oauth") : null;
  const redirectPath = state?.redirect || "/auth/cloud";

  if (url.searchParams.get("error")) {
    oauthError(
      req,
      res,
      redirectPath,
      url.searchParams.get("error_description") || "Google did not complete the sign-in.",
    );
    return;
  }
  if (!state) {
    oauthError(req, res, redirectPath, "This Google sign-in link expired. Try again.");
    return;
  }
  const code = url.searchParams.get("code");
  if (!code) {
    oauthError(req, res, redirectPath, "Google did not return an authorization code.");
    return;
  }

  let token;
  let info;
  try {
    token = await exchangeGoogleCode(req, code);
    info = await googleUserInfo(token.accessToken);
  } catch (error) {
    oauthError(
      req,
      res,
      redirectPath,
      error instanceof Error ? error.message : "Google sign-in could not be completed.",
    );
    return;
  }

  try {
    let account = state?.uid ? await getAccountById(state.uid) : null;
    if (account) {
      account = await saveAccount({
        ...account,
        googleSub: info.subject || account.googleSub,
        picture: info.picture || account.picture,
        provider: account.passwordHash ? "password+google" : "google",
      });
    } else {
      account = await upsertGoogleAccount(info);
    }
    await saveDriveToken(account, token);
    setSession(res, req, account);
    oauthSuccess(req, res, redirectPath);
  } catch (error) {
    oauthError(
      req,
      res,
      redirectPath,
      error instanceof Error ? error.message : "Could not finish Google sign-in.",
    );
  }
}

async function handleSnapshotPut(req, res, account) {
  const body = await readJson(req, 4_450_000);
  let buffer;
  if (body?.encoding === "gzip" && typeof body.data === "string") {
    try {
      buffer = gunzipSync(Buffer.from(body.data, "base64"));
    } catch {
      throw new HttpError(400, "The compressed backup could not be read.", "invalid_backup");
    }
  } else {
    buffer = Buffer.from(JSON.stringify(body), "utf8");
  }
  if (buffer.length > MAX_SNAPSHOT_BYTES) {
    throw new HttpError(413, "That backup is larger than 64 MB.", "too_large");
  }
  try {
    JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new HttpError(400, "The backup must be valid JSON.", "invalid_backup");
  }

  const meta = await saveSnapshot(account, buffer);
  sendJson(res, 200, { ok: true, meta });
}

async function route(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");

  const url = requestUrl(req);
  const segments = requestSegments(req, url);
  const path = segments.join("/");
  const method = req.method || "GET";

  if (path === "healthz") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    sendJson(res, 200, { status: "ok", version: VERSION });
    return;
  }

  if (path === "v1/config") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    sendJson(res, 200, {
      version: VERSION,
      accounts: true,
      googleDrive: {
        configured: googleConfigured(),
        clientId: String(process.env.GOOGLE_CLIENT_ID || ""),
        redirectUri: googleRedirectUri(req),
      },
      maxDriveBytes: 4_000_000,
      devAuth: false,
      orchestration: { configured: false, callback: "" },
      youtube: { configured: false },
    });
    return;
  }

  if (path === "v1/me") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    const account = requireAccount(await currentAccount(req));
    sendJson(res, 200, {
      ok: true,
      version: VERSION,
      driveConnected: driveConnected(account),
      hasPassword: Boolean(account.passwordHash),
      user: publicUser(account),
    });
    return;
  }

  if (path === "v1/auth/register") {
    if (method !== "POST") return methodNotAllowed(res, ["POST"]);
    await handleRegister(req, res);
    return;
  }

  if (path === "v1/auth/login") {
    if (method !== "POST") return methodNotAllowed(res, ["POST"]);
    await handleLogin(req, res);
    return;
  }

  if (path === "v1/auth/logout") {
    if (method !== "POST") return methodNotAllowed(res, ["POST"]);
    clearCookie(res, req, SESSION_COOKIE);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (path === "v1/auth/google/token") {
    if (method !== "POST") return methodNotAllowed(res, ["POST"]);
    await handleGoogleToken(req, res);
    return;
  }

  if (path === "v1/auth/google/start") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    await handleGoogleStart(req, res, url);
    return;
  }

  if (path === "v1/auth/google/callback") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    await handleGoogleCallback(req, res, url);
    return;
  }

  if (path === "v1/sync/snapshot/meta") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    const account = requireAccount(await currentAccount(req));
    sendJson(res, 200, await getSnapshotMeta(account));
    return;
  }

  if (path === "v1/sync/snapshot") {
    const account = requireAccount(await currentAccount(req));
    if (method === "PUT") {
      await handleSnapshotPut(req, res, account);
      return;
    }
    if (method === "GET") {
      const buffer = await readSnapshot(account);
      if (!buffer) {
        throw new HttpError(404, "No cloud backup exists for this account yet.", "not_found");
      }
      // Vercel caps response bodies. A gzip-encoded JSON response keeps large
      // libraries below that cap; browsers transparently decompress it.
      const compressed = gzipSync(buffer);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Content-Length", String(compressed.length));
      res.setHeader("Cache-Control", "no-store");
      res.end(compressed);
      return;
    }
    return methodNotAllowed(res, ["GET", "PUT"]);
  }

  if (path === "v1/sync/push") {
    if (method !== "POST") return methodNotAllowed(res, ["POST"]);
    requireAccount(await currentAccount(req));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (path === "v1/sync/pull") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    requireAccount(await currentAccount(req));
    sendJson(res, 200, { serverTime: new Date().toISOString(), events: [] });
    return;
  }

  if (path === "v1/sync/ack") {
    if (method !== "POST") return methodNotAllowed(res, ["POST"]);
    requireAccount(await currentAccount(req));
    let ids = [];
    try {
      const body = await readJson(req, 200_000);
      ids = Array.isArray(body.ids) ? body.ids : [];
    } catch {
      // Acknowledging an empty batch is harmless.
    }
    sendJson(res, 200, { ok: true, acknowledged: ids.length });
    return;
  }

  if (path === "v1/drive/status") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    const account = requireAccount(await currentAccount(req));
    sendJson(res, 200, { connected: driveConnected(account), version: VERSION });
    return;
  }

  if (path === "v1/drive/files") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    const account = requireAccount(await currentAccount(req));
    const folderId = url.searchParams.get("folderId") || url.searchParams.get("id") || "";
    sendJson(res, 200, await driveList(account, folderId, url.searchParams.get("pageToken") || ""));
    return;
  }

  if (
    segments[0] === "v1" &&
    segments[1] === "drive" &&
    segments[2] === "files" &&
    segments[3]
  ) {
    const account = requireAccount(await currentAccount(req));
    const fileId = decodeSegment(segments[3]);
    if (segments[4] === "content") {
      if (method !== "GET") return methodNotAllowed(res, ["GET"]);
      const download = await driveDownload(account, fileId);
      res.statusCode = 200;
      res.setHeader("Content-Type", download.mimeType);
      res.setHeader("Content-Length", String(download.bytes.length));
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Drive-Name", encodeURIComponent(download.filename));
      res.setHeader("X-Drive-Mime-Type", download.driveMime);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodeURIComponent(download.filename)}`,
      );
      res.end(download.bytes);
      return;
    }
    if (segments.length === 4 && method === "GET") {
      sendJson(res, 200, await driveFile(account, fileId));
      return;
    }
    throw new HttpError(404, "Not found.", "not_found");
  }

  if (path === "v1/drive/disconnect") {
    if (method !== "POST") return methodNotAllowed(res, ["POST"]);
    const account = requireAccount(await currentAccount(req));
    await disconnectDrive(account);
    sendJson(res, 200, { ok: true, connected: false });
    return;
  }

  if (path === "v1/drive/sync") {
    if (method !== "POST") return methodNotAllowed(res, ["POST"]);
    const account = requireAccount(await currentAccount(req));
    const body = await readJson(req, 200_000);
    const folderId = String(body.folderId || "");
    const list = await driveList(account, folderId, "");
    sendJson(res, 200, { folderId, queued: list.files.length, files: list.files });
    return;
  }

  if (path === "v1/links/fetch") {
    if (method !== "GET") return methodNotAllowed(res, ["GET"]);
    const target = url.searchParams.get("url") || "";
    if (!target) throw new HttpError(400, "Missing url.", "invalid_url");
    const fetched = await fetchPublicLink(target);
    res.statusCode = 200;
    res.setHeader("Content-Type", fetched.contentType);
    res.setHeader("Content-Length", String(fetched.bytes.length));
    res.setHeader("Cache-Control", "no-store");
    if (fetched.contentDisposition) {
      res.setHeader("Content-Disposition", fetched.contentDisposition);
    }
    res.end(fetched.bytes);
    return;
  }

  if (
    path === "v1/ask" ||
    path === "v1/quizzes/generate" ||
    path === "v1/youtube/search" ||
    path.startsWith("v1/orchestration/")
  ) {
    throw new HttpError(
      501,
      "That server feature is not enabled on Stride Cloud; the web app uses its on-device engine.",
      "not_implemented",
    );
  }

  throw new HttpError(404, "Not found.", "not_found");
}

export default async function handler(req, res) {
  try {
    await route(req, res);
  } catch (error) {
    if (res.writableEnded) return;
    if (error instanceof HttpError) {
      sendError(res, error.status, error.message, error.code);
      return;
    }
    console.error("Stride Cloud API", error);
    sendError(res, 500, "Something went wrong on Stride Cloud.", "server_error");
  }
}
