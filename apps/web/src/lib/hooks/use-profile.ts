
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/database";

export function useProfile() {
  // `null` means the live query finished and there is no account yet.
  // `undefined` means IndexedDB has not responded yet, so auth can tell the
  // difference between "loading" and "fresh install".
  return useLiveQuery(async () => (await db.profile.get("me")) ?? null, [], undefined);
}
