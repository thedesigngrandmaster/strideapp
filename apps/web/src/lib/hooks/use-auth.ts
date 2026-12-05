
import { useEffect, useState } from "react";
import { AUTH_EVENT, hasSession } from "@/lib/auth";
import { useProfile } from "@/lib/hooks/use-profile";

export function useAuth() {
  const profile = useProfile();
  const [signedIn, setSignedIn] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const sync = () => {
      setSignedIn(hasSession());
      setChecked(true);
    };

    // The local token tells us a session was started; the profile below tells
    // us whether that account still exists on this device.
    sync();
    window.addEventListener(AUTH_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AUTH_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const loading = !checked || profile === undefined;
  const session = signedIn && Boolean(profile?.passwordHash || profile?.cloudAccount);
  const needsOnboarding = Boolean(session && profile && !profile.onboarded);
  const authenticated = Boolean(session && profile?.onboarded);

  return {
    profile,
    loading,
    session,
    signedIn: session,
    needsOnboarding,
    authenticated,
  };
}
