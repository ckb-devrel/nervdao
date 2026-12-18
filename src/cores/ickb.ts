import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { QueryCache, QueryClient, queryOptions, skipToken, useQuery } from "@tanstack/react-query";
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
 * object for another account; a refetch heals that, since the read asks it for its addresses.
 */
export function identityKey(value: object | undefined): number {
  if (value === undefined) {
    return 0;
  }
  let key = identityKeys.get(value);
  if (key === undefined) {
    key = nextIdentityKey++;
    identityKeys.set(value, key);
  }
  return key;
}

/*
 * Sends keep a stale build from being signed. Module state, not a component's: the iCKB page
 * remounts on a wallet reconnect, which would forget a send midway. Accepted: a signature that
 * never settles locks every account's buttons until a reload.
 *
 * - startSend cancels every iCKB state read and build in flight and starts none while busy, so
 *   no figure the send depends on moves while the wallet signs.
 * - refreshIckb moves `at`: a build on a read begun before it may spend what the send spent, so
 *   the card stays locked until a read begun after arrives.
 * - A declined signature ends no send: its build is still unspent.
 *
 * Moments are a counter, not the clock: a send's end and its refresh often share a millisecond.
 */
let moments = 0;
const readMoments = new WeakMap<ickb.State, number>();

/** 0 for a state not read here; unique, so it also keys the read. */
export const readMoment = (state: ickb.State) => readMoments.get(state) ?? 0;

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

// One cache for the whole app, so the dashboard and the iCKB page share one state read.
export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error) => console.error(error) }),
});

export function startSend() {
  setSend({ busy: true, sent: false });
  for (const queryKey of [["ickbState"], ["ickbPreview"]]) {
    void queryClient.cancelQueries({ queryKey });
  }
}

/** Reloads the iCKB state now, or the cards stay locked on the spent build until the next poll. */
export function refreshIckb() {
  setSend({ at: ++moments });
  // Cancelled first: a read in flight began before the send, and invalidating alone lets a first
  // read, one without data yet, run on, leaving the cards to wait for the poll.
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

export function ickbStateOptions(signer: ccc.Signer | undefined) {
  return queryOptions({
    queryKey: ["ickbState", identityKey(signer)],
    queryFn: signer
      ? async () => {
          // Taken at the start: a read still running as a send ends may miss it.
          const at = ++moments;
          const state = await ickb.readState(signer);
          readMoments.set(state, at);
          return state;
        }
      : skipToken,
    // The poll's minute: a screen opening on a younger read shows it without reading.
    staleTime: 60_000,
  });
}

// The read is expensive, so only the iCKB page, where a user waits on the state, polls it;
// elsewhere it is read on load, on a tab shown after a minute and after a send.
export function useIckbState(poll = false) {
  return useQuery({
    ...ickbStateOptions(ccc.useSigner()),
    enabled: !useSend().busy,
    refetchInterval: poll && 60_000,
  });
}
