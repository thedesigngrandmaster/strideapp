
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/database";

export function useProfile() {
  return useLiveQuery(() => db.profile.get("me"), []);
}
