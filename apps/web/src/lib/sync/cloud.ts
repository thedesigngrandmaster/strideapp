import { api } from "@/lib/api/client";
import { META_LAST_SYNC } from "@/lib/constants";
import { isoNow } from "@/lib/date";
import { clearCloudDirty, isCloudDirty } from "@/lib/db/database";
import { exportAllData, getMeta, setMeta } from "@/lib/db/repositories";
import type { Profile } from "@/lib/types";

export const META_CLOUD_BACKUP = "cloudBackupAt";

/**
 * Pushes the local IndexedDB snapshot when the account is signed in and the
 * local cache has changes. Failures stay quiet so offline use is unaffected.
 */
export async function backupCloudNow(
  profile?: Profile | null,
  options: { force?: boolean } = {},
): Promise<boolean> {
  if (!profile?.cloudAccount) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  if (!options.force && !isCloudDirty()) return false;

  try {
    const payload = await exportAllData();
    const result = await api.saveSnapshot(profile.backendUrl, payload);
    clearCloudDirty();
    await setMeta(META_CLOUD_BACKUP, result.meta.updatedAt ?? isoNow());
    await setMeta(META_LAST_SYNC, isoNow());
    return true;
  } catch {
    return false;
  }
}

export async function lastCloudBackupAt(): Promise<string | undefined> {
  return getMeta(META_CLOUD_BACKUP);
}
