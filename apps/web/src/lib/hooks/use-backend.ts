
import { useCallback, useEffect, useState } from "react";
import { api, apiBase, ApiError } from "@/lib/api/client";
import { useOnline } from "@/lib/hooks/use-online";
import type { ServerConfig, ServerStatus } from "@/lib/types";

export interface BackendState {
  checking: boolean;
  reachable: boolean;
  connected: boolean;
  signedIn: boolean;
  config?: ServerConfig;
  server?: ServerStatus;
  error?: string;
  base: string;
}

export function useBackend(backendUrl?: string) {
  const online = useOnline();
  const base = apiBase(backendUrl);
  const [state, setState] = useState<BackendState>({
    checking: false,
    reachable: false,
    connected: false,
    signedIn: false,
    base,
  });

  const refresh = useCallback(async () => {
    if (!online) {
      setState((current) => ({
        ...current,
        checking: false,
        reachable: false,
        connected: false,
        signedIn: false,
        error: "You are offline.",
        base,
      }));
      return;
    }

    setState((current) => ({ ...current, checking: true, base, error: undefined }));
    try {
      await api.health(base);
    } catch (error) {
      setState({
        checking: false,
        reachable: false,
        connected: false,
        signedIn: false,
        base,
        error: error instanceof Error ? error.message : "API unreachable",
      });
      return;
    }

    let config: ServerConfig | undefined;
    try {
      config = await api.config(base);
    } catch {
      // Older servers may not expose /v1/config. Keep going.
    }

    try {
      const server = await api.me(base);
      setState({
        checking: false,
        reachable: true,
        connected: Boolean(server.driveConnected),
        signedIn: true,
        config,
        server,
        base,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setState({
          checking: false,
          reachable: true,
          connected: false,
          signedIn: false,
          config,
          base,
        });
        return;
      }
      setState({
        checking: false,
        reachable: true,
        connected: false,
        signedIn: false,
        config,
        base,
        error: error instanceof Error ? error.message : "Could not load account",
      });
    }
  }, [base, online]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...state, refresh, online };
}
