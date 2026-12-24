import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { QueryCache, QueryClient, skipToken, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

export type Unit = "CKB" | "iCKB";

/** What each direction spends, then yields. */
export const directionUnits: Record<ickb.ConversionDirection, readonly [Unit, Unit]> = {
  "ckb-to-ickb": ["CKB", "iCKB"],
  "ickb-to-ckb": ["iCKB", "CKB"],
};

/** To the minute: seconds would overstate Ready's estimate. */
export function formatTime(at: Date): string {
  return at.toLocaleString(undefined, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function unitOf(ms: number): [number, Intl.RelativeTimeFormatUnit] {
  const minute = 60_000;
  return ms <= 90 * minute ? [minute, "minute"] : ms <= 24 * 60 * minute ? [60 * minute, "hour"] : [24 * 60 * minute, "day"];
}

/** From the clock: the SDK's state carries no tip time. */
export function readyIn(at: Date, language: string): string | undefined {
  const remaining = at.getTime() - Date.now();
  if (remaining <= 0) {
    return undefined;
  }
  const [size, unit] = unitOf(remaining);
  return new Intl.RelativeTimeFormat(language).format(Math.ceil(remaining / size), unit);
}

export function ageOf(at: Date, language: string): string {
  const elapsed = Math.max(0, Date.now() - at.getTime());
  const format = new Intl.RelativeTimeFormat(language, { style: "narrow" });
  const [size, unit] = unitOf(elapsed);
  return format.format(-Math.floor(elapsed / size), unit);
}

const identityKeys = new WeakMap<object, number>();
let nextIdentityKey = 1;

/**
 * A query-key part for a signer, which has no serializable identity. A reconnect can reuse the
 * object for another account, so no data may outlive the wallet: a query under it has `gcTime: 0`,
 * and reads `signal`, without which React Query lets a read in flight finish.
 */
export function identityKey(value: object | undefined) {
  if (!value) return 0;
  if (!identityKeys.has(value)) identityKeys.set(value, nextIdentityKey++);
  return identityKeys.get(value);
}

/*
 * Keeps a stale build from being signed: a build on a state read begun before `at` may spend what
 * a send spent, so the cards stay locked until a newer read arrives. Module state, since the iCKB
 * page remounts on a wallet reconnect. Moments are a counter: two can share a millisecond.
 * Accepted: a signature that never settles locks the buttons until a reload.
 */
let moments = 0;

/** `readAt`, the moment its read began, is unique, so it also keys the read. */
export type IckbState = ickb.State & { readAt: number };

const idle = {
  busy: false,
  at: 0,
  /** Whether the running conversion's transaction may be on the network. */
  sent: false,
};
let send = idle;
const sendListeners = new Set<() => void>();

export function setSend(change: Partial<typeof idle>) {
  send = { ...send, ...change };
  sendListeners.forEach((listener) => listener());
}

// One cache for the whole app, so every page shares one iCKB state read.
export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error) => console.error(error) }),
});

/** Cancels the builds in flight, so the card keeps the one being signed. */
export function startSend() {
  setSend({ busy: true, sent: false });
  void queryClient.cancelQueries({ queryKey: ["ickbPreview"] });
}

/** Reloads the iCKB state now, or the cards stay locked on the spent build until the next poll. */
export function refreshIckb() {
  setSend({ at: ++moments });
  // Invalidating alone would let a first read, one without data yet, run on.
  void queryClient.cancelQueries({ queryKey: ["ickbState"] });
  void queryClient.invalidateQueries({ queryKey: ["ickbState"] });
}

function subscribeSends(listener: () => void) {
  sendListeners.add(listener);
  return () => {
    sendListeners.delete(listener);
  };
}

export function useSend() {
  return useSyncExternalStore(subscribeSends, () => send, () => idle);
}

// The read is expensive, so only the iCKB page polls it.
export function useIckbState(poll = false) {
  const signer = ccc.useSigner();
  return useQuery({
    queryKey: ["ickbState", identityKey(signer)],
    queryFn: signer
      ? async ({ signal }) => {
          // Taken at the start: a read still running as a send ends may miss it.
          const readAt = ++moments;
          const state = await ickb.readState(signer);
          signal.throwIfAborted();
          return { ...state, readAt };
        }
      : skipToken,
    staleTime: 60_000,
    gcTime: 0,
    refetchInterval: poll && 60_000,
  });
}
