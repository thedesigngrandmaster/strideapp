import { HttpError, originFromRequest } from "./http.js";
import { readDriveToken, saveDriveToken } from "./store.js";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";
const GOOGLE_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_FILE_FIELDS = "id,name,mimeType,size,modifiedTime,webViewLink,iconLink,md5Checksum";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const MAX_DRIVE_BYTES = 4_000_000;

const EXPORT_MIMES = {
  "application/vnd.google-apps.document":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.google-apps.spreadsheet":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.google-apps.presentation":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const EXPORT_EXTENSIONS = {
  "application/vnd.google-apps.document": ".docx",
  "application/vnd.google-apps.spreadsheet": ".xlsx",
  "application/vnd.google-apps.presentation": ".pptx",
};

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function googleRedirectUri(req) {
  const configured = String(process.env.GOOGLE_REDIRECT_URL || "").trim();
  if (configured) return configured;
  return `${originFromRequest(req)}/api/v1/auth/google/callback`;
}

export function googleAuthUrl(req, state) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(req),
    response_type: "code",
    scope: `openid email profile ${GOOGLE_DRIVE_SCOPE}`,
    access_type: "offline",
    prompt: "select_account consent",
    include_granted_scopes: "true",
    state,
  });
  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

function tokenRecord(payload) {
  if (!payload?.access_token) {
    throw new HttpError(502, "Google did not return an access token.", "google_token");
  }
  const expiresIn = Number(payload.expires_in) > 0 ? Number(payload.expires_in) : 3600;
  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token || "",
    expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
    scope: payload.scope || "",
    tokenType: payload.token_type || "Bearer",
  };
}

async function tokenRequest(form) {
  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    signal: AbortSignal.timeout(45000),
  });
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = {};
  }
  if (!response.ok || payload.error) {
    const message =
      payload.error_description ||
      payload.error ||
      `Google token endpoint returned ${response.status}`;
    throw new HttpError(502, message, "google_token");
  }
  return tokenRecord(payload);
}

export async function exchangeGoogleCode(req, code) {
  const form = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    redirect_uri: googleRedirectUri(req),
    grant_type: "authorization_code",
  });
  return tokenRequest(form);
}

async function refreshGoogleToken(refreshToken) {
  const form = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    grant_type: "refresh_token",
  });
  return tokenRequest(form);
}

export async function googleUserInfo(accessToken) {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    throw new HttpError(502, "Could not read the Google account.", "google_userinfo");
  }
  const user = await response.json();
  if (!user?.email) {
    throw new HttpError(502, "Google did not return an email address.", "google_userinfo");
  }
  return {
    subject: user.sub,
    email: user.email,
    name: user.name || user.email.split("@")[0],
    picture: user.picture || "",
  };
}

export async function googleAccessToken(account) {
  const token = readDriveToken(account);
  if (!token) {
    throw new HttpError(
      401,
      "Google Drive is not connected for this account. Reconnect Google Drive.",
      "drive_not_connected",
    );
  }
  const now = Math.floor(Date.now() / 1000);
  if (token.accessToken && Number(token.expiresAt) > now + 60) {
    return token.accessToken;
  }
  if (!token.refreshToken) {
    throw new HttpError(
      401,
      "Google Drive access expired. Reconnect Google Drive.",
      "drive_expired",
    );
  }

  let refreshed;
  try {
    refreshed = await refreshGoogleToken(token.refreshToken);
  } catch (error) {
    if (error instanceof HttpError && error.code === "google_token") {
      throw new HttpError(
        401,
        "Google Drive access expired. Reconnect Google Drive.",
        "drive_expired",
      );
    }
    throw error;
  }

  const next = {
    ...token,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken || token.refreshToken,
    expiresAt: refreshed.expiresAt,
    scope: refreshed.scope || token.scope,
    tokenType: refreshed.tokenType || token.tokenType,
  };
  await saveDriveToken(account, next);
  return next.accessToken;
}

export function validDriveId(value) {
  return /^[A-Za-z0-9_-]{8,256}$/.test(String(value || ""));
}

function escapeDriveQuery(value) {
  return String(value).replaceAll("\\", "\\\\").replaceAll("'", "\\'");
}

async function driveJson(token, endpoint) {
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(60000),
  });
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = {};
  }
  if (!response.ok) throw driveHttpError(response.status, payload);
  return payload;
}

function driveHttpError(status, payload) {
  let message = payload?.error?.message || `Google Drive returned ${status}`;
  if (status === 401) message = "Google Drive access expired. Reconnect Google Drive.";
  if (status === 403 && /disabled/i.test(message)) {
    message = "The Google Drive API is not enabled for this OAuth project.";
  }
  return new HttpError(status, message, "drive_error");
}

export async function driveList(account, folderId, pageToken) {
  if (!validDriveId(folderId)) {
    throw new HttpError(400, "Invalid Drive folder ID.", "invalid_drive_id");
  }
  const token = await googleAccessToken(account);
  const params = new URLSearchParams({
    q: `'${escapeDriveQuery(folderId)}' in parents and trashed = false`,
    fields: `nextPageToken,files(${DRIVE_FILE_FIELDS})`,
    pageSize: "200",
    orderBy: "folder,name_natural",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });
  if (pageToken) params.set("pageToken", pageToken);
  const payload = await driveJson(token, `${DRIVE_API}/files?${params.toString()}`);
  return {
    files: Array.isArray(payload.files) ? payload.files : [],
    ...(payload.nextPageToken ? { nextPageToken: payload.nextPageToken } : {}),
  };
}

export async function driveFile(account, fileId) {
  if (!validDriveId(fileId)) {
    throw new HttpError(400, "Invalid Drive file ID.", "invalid_drive_id");
  }
  const token = await googleAccessToken(account);
  const params = new URLSearchParams({
    fields: DRIVE_FILE_FIELDS,
    supportsAllDrives: "true",
  });
  return driveJson(
    token,
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
  );
}

function ensureExtension(name, mimeType) {
  const lower = String(name || "").toLowerCase();
  for (const extension of [
    ".pdf",
    ".docx",
    ".pptx",
    ".xlsx",
    ".txt",
    ".md",
    ".csv",
    ".json",
    ".html",
    ".htm",
  ]) {
    if (lower.endsWith(extension)) return name;
  }
  switch (mimeType) {
    case "application/pdf":
      return `${name}.pdf`;
    case "text/plain":
      return `${name}.txt`;
    case "text/markdown":
      return `${name}.md`;
    case "text/csv":
      return `${name}.csv`;
    case "application/json":
      return `${name}.json`;
    case "text/html":
      return `${name}.html`;
    default:
      return name;
  }
}

export async function driveDownload(account, fileId) {
  const file = await driveFile(account, fileId);
  if (file.mimeType === FOLDER_MIME) {
    throw new HttpError(400, "That Drive item is a folder.", "drive_folder");
  }
  if (file.size) {
    const size = Number(file.size);
    if (Number.isFinite(size) && size > MAX_DRIVE_BYTES) {
      throw new HttpError(
        413,
        "That Drive file is larger than 4 MB. Download it and import the pages you need.",
        "drive_too_large",
      );
    }
  }

  const token = await googleAccessToken(account);
  const exportMime = EXPORT_MIMES[file.mimeType];
  let endpoint = `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
  let filename = file.name || fileId;
  let driveMime = file.mimeType;
  if (exportMime) {
    endpoint = `${DRIVE_API}/files/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent(
      exportMime,
    )}`;
    filename += EXPORT_EXTENSIONS[file.mimeType] || "";
    driveMime = exportMime;
  } else {
    filename = ensureExtension(filename, file.mimeType);
  }

  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      // Keep the status message.
    }
    throw driveHttpError(response.status, payload);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_DRIVE_BYTES) {
    throw new HttpError(
      413,
      "That Drive file is larger than 4 MB. Download it and import the pages you need.",
      "drive_too_large",
    );
  }

  return {
    bytes: buffer,
    filename,
    mimeType: response.headers.get("content-type") || driveMime || "application/octet-stream",
    driveMime: file.mimeType,
  };
}
