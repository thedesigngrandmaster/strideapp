import type {
  AskRequest,
  AskResponse,
  CloudSnapshotMeta,
  OrchestrationJob,
  OrchestrationSyncEvent,
  OrchestrationWorkflow,
  Quiz,
  QuizGenerationRequest,
  QuizQuestion,
  ServerConfig,
  ServerStatus,
  YouTubeSearchRequest,
  YouTubeSearchResponse,
} from "@/lib/types";
import type { DriveFile } from "@/lib/drive/google-drive";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

const LOCAL_API = "http://localhost:8080";

export function apiBase(override?: string): string {
  const configured = override?.trim() || import.meta.env.VITE_API_URL?.trim() || "";
  let base = configured || (import.meta.env.PROD ? "/api" : LOCAL_API);
  // A profile restored from an older local build can still point at the Go dev
  // server. On the deployed app, always use the same-origin serverless API.
  if (
    import.meta.env.PROD &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(base)
  ) {
    base = "/api";
  }
  return base.replace(/\/$/, "");
}

async function rawRequest(
  base: string,
  path: string,
  init: RequestInit = {},
  timeoutMs = 20_000,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${base}${path}`, {
      ...init,
      credentials: "include",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      let code: string | undefined;
      try {
        const body = (await response.json()) as { error?: string; code?: string };
        message = body.error ?? message;
        code = body.code;
      } catch {
        // Keep the status-based message.
      }
      throw new ApiError(message, response.status, code);
    }
    return response;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("The request timed out.", 0, "timeout");
    }
    throw new ApiError(
      error instanceof Error ? error.message : "Could not reach the StrideApp API.",
      0,
      "network",
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function request<T>(
  base: string,
  path: string,
  init: RequestInit = {},
  timeoutMs = 20_000,
): Promise<T> {
  const response = await rawRequest(base, path, init, timeoutMs);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function filenameFromResponse(response: Response): string | null {
  const encodedName = response.headers.get("x-drive-name");
  if (encodedName) {
    try {
      return decodeURIComponent(encodedName);
    } catch {
      return encodedName;
    }
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const extended = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (extended) {
    try {
      return decodeURIComponent(extended);
    } catch {
      return extended;
    }
  }
  const simple = disposition.match(/filename="?([^";]+)"?/i)?.[1];
  return simple ?? null;
}

interface DriveListResponse {
  files: Array<Omit<DriveFile, "size"> & { size?: string | number }>;
  nextPageToken?: string;
}

function normalizeDriveFile(
  file: Omit<DriveFile, "size"> & { size?: string | number },
): DriveFile {
  const parsedSize =
    typeof file.size === "string" ? Number(file.size) : file.size;
  return {
    ...file,
    size: Number.isFinite(parsedSize) ? parsedSize : undefined,
  };
}

export interface DriveDownloadResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  driveMimeType: string;
}

export interface CloudCredentials {
  email: string;
  password: string;
  name?: string;
}

const MAX_SNAPSHOT_REQUEST_BYTES = 4_400_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

async function snapshotRequestBody(payload: unknown): Promise<string> {
  const json = JSON.stringify(payload);
  const encoded = new TextEncoder().encode(json);
  if (encoded.byteLength <= MAX_SNAPSHOT_REQUEST_BYTES) return json;

  if (typeof CompressionStream !== "undefined") {
    try {
      const stream = new Blob([encoded])
        .stream()
        .pipeThrough(new CompressionStream("gzip"));
      const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
      const data = bytesToBase64(compressed);
      if (data.length <= MAX_SNAPSHOT_REQUEST_BYTES) {
        return JSON.stringify({
          encoding: "gzip",
          data,
          originalBytes: encoded.byteLength,
        });
      }
    } catch {
      // Fall through to the clear size error below.
    }
  }

  throw new ApiError(
    "This backup is too large to sync. Remove large files or keep this device as the local copy.",
    413,
    "too_large",
  );
}

export const api = {
  health(base?: string): Promise<{ status: string; version?: string }> {
    return request(apiBase(base), "/healthz", { method: "GET" }, 5_000);
  },

  fetchLink(url: string, base?: string): Promise<Response> {
    return rawRequest(
      apiBase(base),
      `/v1/links/fetch?url=${encodeURIComponent(url)}`,
      { method: "GET", headers: { Accept: "*/*" } },
      45_000,
    );
  },

  me(base?: string): Promise<ServerStatus> {
    return request(apiBase(base), "/v1/me", { method: "GET" }, 8_000);
  },

  config(base?: string): Promise<ServerConfig> {
    return request(apiBase(base), "/v1/config", { method: "GET" }, 8_000);
  },

  register(base: string | undefined, credentials: CloudCredentials): Promise<ServerStatus> {
    return request(apiBase(base), "/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(credentials),
    }, 20_000);
  },

  login(base: string | undefined, credentials: CloudCredentials): Promise<ServerStatus> {
    return request(apiBase(base), "/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    }, 20_000);
  },

  googleToken(
    base: string | undefined,
    payload: {
      access_token: string;
      expires_in?: number;
      scope?: string;
      token_type?: string;
      mode?: "signin" | "connect";
    },
  ): Promise<ServerStatus> {
    return request(
      apiBase(base),
      "/v1/auth/google/token",
      { method: "POST", body: JSON.stringify(payload) },
      30_000,
    );
  },

  async logout(base?: string): Promise<void> {
    await request(apiBase(base), "/v1/auth/logout", { method: "POST" }, 8_000);
  },

  driveList(
    base: string | undefined,
    folderId: string,
    pageToken?: string,
  ): Promise<{ files: DriveFile[]; nextPageToken?: string }> {
    const query = new URLSearchParams({ folderId });
    if (pageToken) query.set("pageToken", pageToken);
    return request<DriveListResponse>(
      apiBase(base),
      `/v1/drive/files?${query.toString()}`,
      { method: "GET" },
      30_000,
    ).then((payload) => ({
      files: (payload.files ?? []).map(normalizeDriveFile),
      nextPageToken: payload.nextPageToken,
    }));
  },

  driveFile(base: string | undefined, fileId: string): Promise<DriveFile> {
    return request<Omit<DriveFile, "size"> & { size?: string | number }>(
      apiBase(base),
      `/v1/drive/files/${encodeURIComponent(fileId)}`,
      { method: "GET" },
      20_000,
    ).then(normalizeDriveFile);
  },

  async driveContent(
    base: string | undefined,
    fileId: string,
  ): Promise<DriveDownloadResult> {
    const response = await rawRequest(
      apiBase(base),
      `/v1/drive/files/${encodeURIComponent(fileId)}/content`,
      { method: "GET" },
      120_000,
    );
    const blob = await response.blob();
    const mimeType =
      response.headers.get("content-type") || blob.type || "application/octet-stream";
    const driveMimeType = response.headers.get("x-drive-mime-type") ?? mimeType;
    const filename = filenameFromResponse(response) ?? `${fileId}.bin`;
    return { blob, filename, mimeType, driveMimeType };
  },

  snapshotMeta(base?: string): Promise<CloudSnapshotMeta> {
    return request(apiBase(base), "/v1/sync/snapshot/meta", { method: "GET" }, 20_000);
  },

  async saveSnapshot(
    base: string | undefined,
    payload: unknown,
  ): Promise<{ ok: boolean; meta: CloudSnapshotMeta }> {
    const body = await snapshotRequestBody(payload);
    return request(apiBase(base), "/v1/sync/snapshot", {
      method: "PUT",
      body,
    }, 90_000);
  },

  getSnapshot(base?: string): Promise<unknown> {
    return request(apiBase(base), "/v1/sync/snapshot", { method: "GET" }, 90_000);
  },

  disconnectDrive(base?: string): Promise<{ ok: boolean; connected: boolean }> {
    return request(apiBase(base), "/v1/drive/disconnect", { method: "POST" }, 20_000);
  },

  async ask(base: string | undefined, payload: AskRequest): Promise<AskResponse> {
    return request(apiBase(base), "/v1/ask", {
      method: "POST",
      body: JSON.stringify(payload),
    }, 60_000);
  },

  async generateQuiz(
    base: string | undefined,
    payload: QuizGenerationRequest,
  ): Promise<{ quiz: Quiz; questions: QuizQuestion[] }> {
    return request(apiBase(base), "/v1/quizzes/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }, 60_000);
  },

  async youtubeSearch(
    base: string | undefined,
    payload: YouTubeSearchRequest,
  ): Promise<YouTubeSearchResponse> {
    const params = new URLSearchParams({ q: payload.query });
    if (payload.courseCode) params.set("course", payload.courseCode);
    if (payload.limit) params.set("limit", String(payload.limit));
    return request(apiBase(base), `/v1/youtube/search?${params.toString()}`, {
      method: "GET",
    }, 30_000);
  },

  triggerOrchestration(
    base: string | undefined,
    payload: {
      workflow: OrchestrationWorkflow;
      event?: string;
      payload?: Record<string, unknown>;
    },
  ): Promise<{ ok: boolean; job: OrchestrationJob; workflow: string }> {
    return request(apiBase(base), "/v1/orchestration/trigger", {
      method: "POST",
      body: JSON.stringify(payload),
    }, 30_000);
  },

  orchestrationJobs(
    base: string | undefined,
    limit = 25,
  ): Promise<{ jobs: OrchestrationJob[] }> {
    return request(apiBase(base), `/v1/orchestration/jobs?limit=${limit}`, {
      method: "GET",
    }, 20_000);
  },

  pullSyncEvents(
    base: string | undefined,
    since?: string,
    limit = 50,
  ): Promise<{ serverTime: string; events: OrchestrationSyncEvent[] }> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (since) params.set("since", since);
    return request(apiBase(base), `/v1/sync/pull?${params.toString()}`, {
      method: "GET",
    }, 20_000);
  },

  acknowledgeSyncEvents(
    base: string | undefined,
    ids: string[],
  ): Promise<{ ok: boolean; acknowledged: number }> {
    return request(apiBase(base), "/v1/sync/ack", {
      method: "POST",
      body: JSON.stringify({ ids }),
    }, 20_000);
  },

  async syncDrive(
    base: string | undefined,
    folderId: string,
  ): Promise<{ queued: number; folderId: string }> {
    return request(apiBase(base), "/v1/drive/sync", {
      method: "POST",
      body: JSON.stringify({ folderId }),
    }, 30_000);
  },

  async driveStatus(
    base: string | undefined,
  ): Promise<{ connected: boolean; lastSyncAt?: string; folderId?: string }> {
    return request(apiBase(base), "/v1/drive/status", { method: "GET" }, 8_000);
  },

  async pushOutbox(
    base: string | undefined,
    payload: {
      entity: string;
      operation: string;
      payload: unknown;
      idempotencyKey: string;
    },
  ): Promise<{ ok: boolean }> {
    return request(apiBase(base), "/v1/sync/push", {
      method: "POST",
      body: JSON.stringify(payload),
    }, 20_000);
  },

  async pull(
    base: string | undefined,
    since?: string,
  ): Promise<{ serverTime: string; documents?: unknown[]; topics?: unknown[] }> {
    const query = since ? `?since=${encodeURIComponent(since)}` : "";
    return request(apiBase(base), `/v1/sync/pull${query}`, { method: "GET" }, 30_000);
  },
};
