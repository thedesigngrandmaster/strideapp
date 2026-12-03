import { api, ApiError } from "@/lib/api/client";
import { META_LAST_SYNC } from "@/lib/constants";
import { isoNow } from "@/lib/date";
import {
  listOutbox,
  markOutboxError,
  removeOutbox,
  setMeta,
} from "@/lib/db/repositories";
import type { Profile } from "@/lib/types";

export interface FlushResult {
  sent: number;
  failed: number;
  pending: number;
}

let flushing = false;

/**
 * Replays queued mutations in order. Idempotency keys make retries safe.
 * Called on `online`, on visibility change, and on a slow interval.
 */
export async function flushOutbox(profile?: Profile | null): Promise<FlushResult> {
  if (flushing || typeof navigator === "undefined" || !navigator.onLine) {
    return { sent: 0, failed: 0, pending: 0 };
  }

  const items = await listOutbox();
  if (items.length === 0) return { sent: 0, failed: 0, pending: 0 };

  flushing = true;
  let sent = 0;
  let failed = 0;

  try {
    for (const item of items) {
      try {
        await api.pushOutbox(profile?.backendUrl, {
          entity: item.entity,
          operation: item.operation,
          payload: item.payload,
          idempotencyKey: item.idempotencyKey,
        });
        await removeOutbox(item.id);
        sent += 1;
      } catch (error) {
        failed += 1;
        const message =
          error instanceof ApiError
            ? error.status > 0 && error.status < 500
              ? `Rejected: ${error.message}`
              : error.message
            : "Unknown sync error";
        await markOutboxError(item.id, message);
      }
    }

    if (sent > 0) {
      await setMeta(META_LAST_SYNC, isoNow());
    }
  } finally {
    flushing = false;
  }

  const pending = await listOutbox().then((rows) => rows.length);
  return { sent, failed, pending };
}

export async function syncNow(profile?: Profile | null): Promise<FlushResult> {
  return flushOutbox(profile);
}
