import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getDemoCatalog, getGameState } from "../game.functions";
import { haptic, tg } from "../telegram-webapp";
import { demoState } from "./demo";
import type { GameState } from "./types";

export const STATE_KEY = ["game-state"] as const;

let clockOffset = 0;
export const serverNow = () => Date.now() + clockOffset;

export function useGame() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return useQuery({
    queryKey: STATE_KEY,
    enabled: ready,
    staleTime: 20_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<GameState> => {
      const s = tg() ? await getGameState() : demoState(await getDemoCatalog());
      clockOffset = Date.parse(s.serverNow) - Date.now();
      return s;
    },
  });
}

/** Re-renders every `ms` with the server-aligned clock. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Wraps a game action: demo guard, haptics, toast and state refresh. */
export function useAction<TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>,
  opts: { success?: (r: NoInfer<TResult>) => string | null; silent?: boolean } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: TArgs) => {
      const s = qc.getQueryData<GameState>(STATE_KEY);
      if (!s || s.demo) throw new Error("Open TALON in Telegram to play");
      return fn(args);
    },
    onSuccess: (r) => {
      haptic.success();
      const msg = opts.success?.(r);
      if (msg) toast.success(msg);
      void qc.invalidateQueries({ queryKey: STATE_KEY });
    },
    onError: (e: Error) => {
      haptic.error();
      if (!opts.silent) toast.error(e.message);
    },
  });
}
