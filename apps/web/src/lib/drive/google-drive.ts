import { MAX_LINK_BYTES } from "@/lib/documents/extract";

const GIS_SRC = "https://accounts.google.com/gsi/client";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const IDENTITY_SCOPE = "openid email profile";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const TOKEN_KEY = "stride.google-drive.token";
const FOLDER_MIME = "application/vnd.google-apps.folder";

const GOOGLE_EXPORTS: Record<
  string,
  { exportMime: string; extension: string; label: string }
> = {
  "application/vnd.google-apps.document": {
    exportMime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extension: "docx",
    label: "Google Doc",
  },
  "application/vnd.google-apps.spreadsheet": {
    exportMime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extension: "xlsx",
    label: "Google Sheet",
  },
  "application/vnd.google-apps.presentation": {
    exportMime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extension: "pptx",
    label: "Google Slides",
  },
};

const MIME_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-excel": "xlsx",
  "application/vnd.ms-powerpoint": "pptx",
  "application/msword": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
  "text/csv": "csv",
  "application/json": "json",
  "text/html": "html",
};

const SUPPORTED_EXTENSIONS = new Set([
  "pdf",
  "docx",
  "pptx",
  "xlsx",
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "xml",
  "log",
  "html",
  "htm",
]);

export const GOOGLE_DRIVE_CLIENT_ID = (
  import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ""
).trim();

export function isGoogleDriveConfigured(): boolean {
  return GOOGLE_DRIVE_CLIENT_ID.length > 0;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: number;
  modifiedTime: string;
  webViewLink?: string;
  iconLink?: string;
  md5Checksum?: string;
}

export interface DriveToken {
  accessToken: string;
  expiresAt: number;
  expiresIn: number;
  scope?: string;
  account?: string;
}

export interface DriveResolution {
  kind: "folder" | "file";
  folderName?: string;
  files: DriveFile[];
}

export interface DriveDownload {
  file: File;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export class GoogleDriveError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "GoogleDriveError";
    this.status = status;
  }
}

interface TokenResponse {
  access_token?: string;
  expires_in?: string | number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void;
}

interface GoogleOauth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (error: unknown) => void;
    ux_mode?: "popup" | "redirect";
  }) => TokenClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleOauth2;
      };
    };
  }
}

let gisPromise: Promise<void> | null = null;

export function prepareGoogleDrive(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisPromise) return gisPromise;

  gisPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SRC}"]`,
    );

    const finish = () => {
      if (window.google?.accounts?.oauth2) resolve();
      else reject(new GoogleDriveError("Google sign-in did not load. Check your connection."));
    };

    if (existing) {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener(
        "error",
        () => reject(new GoogleDriveError("Google sign-in could not be loaded.")),
        { once: true },
      );
      window.setTimeout(finish, 8000);
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finish;
    script.onerror = () =>
      reject(new GoogleDriveError("Google sign-in could not be loaded."));
    document.head.appendChild(script);
  }).finally(() => {
    if (!window.google?.accounts?.oauth2) gisPromise = null;
  });

  return gisPromise;
}

export function getStoredDriveToken(): DriveToken | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DriveToken;
    if (!parsed.accessToken || !parsed.expiresAt) return null;
    if (parsed.expiresAt <= Date.now() + 30_000) {
      window.sessionStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function storeDriveToken(token: DriveToken): void {
  window.sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token));
}

export function clearDriveConnection(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TOKEN_KEY);
}

async function requestGoogleToken(
  scope: string,
  prompt: string,
  purpose: string,
): Promise<DriveToken> {
  if (!isGoogleDriveConfigured()) {
    throw new GoogleDriveError(
      "Google is not configured for this build. Add VITE_GOOGLE_CLIENT_ID and redeploy.",
    );
  }

  if (!window.google?.accounts?.oauth2) {
    await prepareGoogleDrive();
  }
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new GoogleDriveError("Google sign-in is unavailable in this browser.");
  }

  const response = await new Promise<TokenResponse>((resolve, reject) => {
    let settled = false;
    const finish = (value: TokenResponse) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(value);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      reject(
        error instanceof Error
          ? error
          : new GoogleDriveError(`${purpose} was not granted.`),
      );
    };
    const timeout = window.setTimeout(
      () => fail(new GoogleDriveError(`${purpose} timed out. Try again.`)),
      90_000,
    );

    try {
      const client = oauth2.initTokenClient({
        client_id: GOOGLE_DRIVE_CLIENT_ID,
        scope,
        ux_mode: "popup",
        callback: (result) => {
          if (result.error || !result.access_token) {
            fail(
              new GoogleDriveError(
                result.error_description || `${purpose} was not granted.`,
              ),
            );
            return;
          }
          finish(result);
        },
        error_callback: (error) => fail(error),
      });
      client.requestAccessToken({ prompt });
    } catch (error) {
      fail(error);
    }
  });

  if (!response.access_token) {
    throw new GoogleDriveError("Google did not return an access token.");
  }

  const expiresIn = Number(response.expires_in ?? 3600);
  const safeExpiresIn = Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600;
  const token: DriveToken = {
    accessToken: response.access_token,
    expiresAt: Date.now() + safeExpiresIn * 1000,
    expiresIn: safeExpiresIn,
    scope: response.scope,
  };

  try {
    token.account = await getDriveAccount(token.accessToken);
  } catch {
    // The Drive permission is enough. Account details are only a nicety.
  }

  storeDriveToken(token);
  return token;
}

export function connectGoogleDrive(): Promise<DriveToken> {
  return requestGoogleToken(DRIVE_SCOPE, "consent", "Google Drive permission");
}

/**
 * Starts a popup Google sign-in that also grants read-only Drive access.
 * The returned token is exchanged for a Stride Cloud session by the API.
 */
export function connectGoogleIdentity(): Promise<DriveToken> {
  return requestGoogleToken(
    `${IDENTITY_SCOPE} ${DRIVE_SCOPE}`,
    "select_account consent",
    "Google sign-in permission",
  );
}

export function driveFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${folderId}`;
}

export function driveFileUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/view`;
}

export interface ParsedDriveLink {
  kind: "folder" | "file" | "unknown";
  id: string;
}

export function parseGoogleDriveLink(input: string): ParsedDriveLink | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[A-Za-z0-9_-]{8,}$/.test(trimmed) && !trimmed.includes("/")) {
    return { kind: "unknown", id: trimmed };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (host !== "drive.google.com" && host !== "docs.google.com") return null;

  if (host === "docs.google.com") {
    const doc = url.pathname.match(
      /\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]+)/,
    );
    if (doc) return { kind: "file", id: doc[2] };
  }

  const folder = url.pathname.match(/\/folders\/([A-Za-z0-9_-]+)/);
  if (folder) return { kind: "folder", id: folder[1] };

  const file = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
  if (file) return { kind: "file", id: file[1] };

  const id = url.searchParams.get("id");
  if (id && /^[A-Za-z0-9_-]+$/.test(id)) return { kind: "unknown", id };

  return null;
}

function driveNameWithExtension(name: string, mimeType: string): string {
  const currentExtension = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  if (currentExtension && SUPPORTED_EXTENSIONS.has(currentExtension)) return name;

  const exportInfo = GOOGLE_EXPORTS[mimeType];
  const extension = exportInfo?.extension ?? MIME_EXTENSIONS[mimeType];
  if (!extension) return name;
  return `${name}.${extension}`;
}

export function isSupportedDriveFile(file: DriveFile): boolean {
  if (file.mimeType === FOLDER_MIME) return false;
  if (GOOGLE_EXPORTS[file.mimeType]) return true;

  const extension = file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? "";
  if (SUPPORTED_EXTENSIONS.has(extension)) return true;
  return Boolean(MIME_EXTENSIONS[file.mimeType]);
}

export function driveFileLabel(file: DriveFile): string {
  const exportInfo = GOOGLE_EXPORTS[file.mimeType];
  if (exportInfo) return exportInfo.label;
  const extension = file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toUpperCase();
  return extension || "Document";
}

function escapeQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function driveFetch(
  path: string,
  accessToken: string,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(`${DRIVE_API}/${path}`, {
    ...init,
    headers: {
      ...init?.headers,
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.ok) return response;

  let message = `Google Drive returned ${response.status}.`;
  try {
    const payload = (await response.json()) as {
      error?: { message?: string };
    };
    if (payload.error?.message) message = payload.error.message;
  } catch {
    // Keep the status-based message.
  }

  if (response.status === 401) {
    clearDriveConnection();
    throw new GoogleDriveError(
      "Your Google Drive session expired. Reconnect to continue.",
      401,
    );
  }
  if (response.status === 403) {
    throw new GoogleDriveError(
      message ||
        "Google Drive denied access. Check that the Drive API is enabled and the folder is shared with your account.",
      403,
    );
  }
  throw new GoogleDriveError(message, response.status);
}

const FILE_FIELDS =
  "id,name,mimeType,size,modifiedTime,webViewLink,iconLink,md5Checksum";

export async function getDriveAccount(accessToken: string): Promise<string> {
  const response = await driveFetch(
    "about?fields=user(displayName,emailAddress)",
    accessToken,
  );
  const payload = (await response.json()) as {
    user?: { displayName?: string; emailAddress?: string };
  };
  return payload.user?.emailAddress || payload.user?.displayName || "Google account";
}

export async function getDriveFile(
  fileId: string,
  accessToken: string,
): Promise<DriveFile> {
  const response = await driveFetch(
    `files/${encodeURIComponent(fileId)}?fields=${encodeURIComponent(FILE_FIELDS)}&supportsAllDrives=true`,
    accessToken,
  );
  const payload = (await response.json()) as DriveFile & { size?: string };
  return {
    ...payload,
    size: payload.size ? Number(payload.size) : undefined,
  };
}

export async function listDriveFolder(
  folderId: string,
  accessToken: string,
): Promise<DriveFile[]> {
  if (!/^[A-Za-z0-9_-]+$/.test(folderId)) {
    throw new GoogleDriveError("That Drive folder ID is not valid.");
  }

  const files: DriveFile[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      q: `'${escapeQueryValue(folderId)}' in parents and trashed = false`,
      fields: `nextPageToken,files(${FILE_FIELDS})`,
      pageSize: "200",
      orderBy: "folder,name_natural",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pageToken) params.set("pageToken", pageToken);

    const response = await driveFetch(`files?${params.toString()}`, accessToken);
    const payload = (await response.json()) as {
      nextPageToken?: string;
      files?: Array<DriveFile & { size?: string }>;
    };

    for (const file of payload.files ?? []) {
      files.push({
        ...file,
        size: file.size ? Number(file.size) : undefined,
      });
    }
    pageToken = payload.nextPageToken;
  } while (pageToken && files.length < 500);

  return files.sort((left, right) =>
    left.name.localeCompare(right.name, undefined, {
      numeric: true,
      sensitivity: "base",
    }),
  );
}

export async function resolveDriveInput(
  input: string,
  accessToken: string,
): Promise<DriveResolution> {
  const parsed = parseGoogleDriveLink(input);
  if (!parsed) {
    throw new GoogleDriveError(
      "Paste a Google Drive folder link, a Drive file link, or a Google Docs link.",
    );
  }

  if (parsed.kind === "folder") {
    const [files, folder] = await Promise.all([
      listDriveFolder(parsed.id, accessToken),
      getDriveFile(parsed.id, accessToken).catch(() => null),
    ]);
    return {
      kind: "folder",
      folderName: folder?.name,
      files,
    };
  }

  const file = await getDriveFile(parsed.id, accessToken);
  if (file.mimeType === FOLDER_MIME) {
    const files = await listDriveFolder(file.id, accessToken);
    return { kind: "folder", folderName: file.name, files };
  }

  return { kind: "file", files: [file] };
}

export async function downloadDriveFile(
  file: DriveFile,
  accessToken: string,
): Promise<DriveDownload> {
  if (file.size && file.size > MAX_LINK_BYTES) {
    throw new GoogleDriveError(
      `“${file.name}” is ${Math.round(file.size / (1024 * 1024))} MB. Drive imports are limited to 30 MB per file.`,
    );
  }

  const exportInfo = GOOGLE_EXPORTS[file.mimeType];
  const path = exportInfo
    ? `files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(exportInfo.exportMime)}`
    : `files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;

  const response = await driveFetch(path, accessToken);
  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > MAX_LINK_BYTES) {
    throw new GoogleDriveError("That Drive file is larger than 30 MB.");
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_LINK_BYTES) {
    throw new GoogleDriveError("That Drive file is larger than 30 MB.");
  }

  const mimeType =
    exportInfo?.exportMime ||
    response.headers.get("content-type") ||
    file.mimeType ||
    "application/octet-stream";
  const name = driveNameWithExtension(file.name, file.mimeType);

  return {
    file: new File([buffer], name, {
      type: mimeType,
      lastModified: file.modifiedTime ? new Date(file.modifiedTime).getTime() : Date.now(),
    }),
    name,
    mimeType,
    sizeBytes: buffer.byteLength,
  };
}
