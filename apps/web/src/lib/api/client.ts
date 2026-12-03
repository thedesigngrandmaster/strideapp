import type {
  AskRequest,
  AskResponse,
  Quiz,
  QuizGenerationRequest,
  QuizQuestion,
  ServerStatus,
} from "@/lib/types";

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

export function apiBase(override?: string): string {
  const base = override?.trim() || import.meta.env.VITE_API_URL || "http://localhost:8080";
  return base.replace(/\/$/, "");
}

async function request<T>(
  base: string,
  path: string,
  init: RequestInit = {},
  timeoutMs = 20_000,
): Promise<T> {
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

    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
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

export const api = {
  health(base?: string): Promise<{ status: string; version?: string }> {
    return request(apiBase(base), "/healthz", { method: "GET" }, 5_000);
  },

  me(base?: string): Promise<ServerStatus> {
    return request(apiBase(base), "/v1/me", { method: "GET" }, 8_000);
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
