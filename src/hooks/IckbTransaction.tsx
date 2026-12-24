"use client";

import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNotification } from "@/context/NotificationProvider";
import { directionUnits, refreshIckb, setSend, startSend, useSend, type IckbState } from "@/cores/ickb";
import type { TFunction } from "i18next";
import { ButtonLoadingContent } from "@/app/components/ButtonLoadingContent";
import { formatError } from "@/utils/errorUtils";
import { exactText } from "@/cores/ickbFigures";
import { useGetExplorerLink } from "@/hooks/Explorer";

const MINUTE_MS = 60 * 1000;

type Built = Extract<ickb.ConversionTransactionResult, { ok: true }>;

/**
 * True once committed; false keeps the amount for a retry.
 * Watched to the end: breaking out would skip the SDK's cache cleanup on a later rejection.
 */
export function useConvert() {
  const signer = ccc.useSigner();
  const { t } = useTranslation();
  const { showNotification, removeNotification } = useNotification();
  const { withTx } = useGetExplorerLink();

  return async (built: Built) => {
    if (!signer) {
      return false;
    }
    startSend();
    let progressId: string | undefined;
    // The sent step comes once, before every pending one.
    let sentAt = 0;
    let wentThrough = false;
    let declined = false;
    try {
      for await (const step of ickb.commitTransaction(signer, built)) {
        const hash = step.txHash;
        if (step.ok && step.status === "committed") {
          wentThrough = true;
          const key = built.conversionKind === "collect-only" ? "ickbTx.collected" : "ickbTx.confirmed";
          showNotification("success", withTx(key, hash));
        } else if (step.ok) {
          if (step.status === "sent") {
            sentAt = Date.now();
            setSend({ sent: true });
          }
          // The SDK retries a cause itself and the transaction may still confirm: logged, not shown.
          if (step.cause) {
            console.warn("iCKB transaction retrying:", step.cause);
          }
          progressId ??= showNotification("progress", withTx("notifications.pendingTransaction", hash));
          // The SDK steps every 10 s; past the first minute, holding each step a minute sets the
          // pace, since the SDK then waits only what is left of its 10 s.
          if (Date.now() - sentAt >= MINUTE_MS) {
            await ccc.sleep(MINUTE_MS);
          }
        } else if (step.reason === "inputs-pending") {
          // Nothing was signed, but the build is dead: refreshIckb below rebuilds it.
          showNotification("info", t("ickbTxInfo.inputsPending"));
        } else if (step.reason === "not-signed") {
          declined = true;
          // Logged too: a decline cannot be told from a wallet that failed.
          console.warn("iCKB transaction not signed:", step.cause);
          showNotification(
            "info",
            t("ickbTx.notSigned", { error: formatError(step.cause) }),
          );
        } else if (step.reason === "expired") {
          showNotification("error", t("ickbTx.expired"));
        } else if (step.reason === "abandoned") {
          showNotification("error", withTx("ickbTx.abandoned", hash));
        } else if (step.reason === "rejected") {
          // A message part, not an interpolation, which this app's i18n would parse as markup.
          // Logged for the node's raw reason, which the message drops.
          if (step.cause) {
            console.error("iCKB transaction rejected:", step.cause);
          }
          showNotification("error", withTx("ickbTx.rejected", hash), step.cause?.message);
        } else {
          step.reason satisfies never;
        }
      }
      return wentThrough;
    } catch (error) {
      // The SDK throws only before the broadcast.
      console.error("iCKB transaction failed:", error);
      showNotification("error", t("ickbTx.unexpectedError"));
      return false;
    } finally {
      if (progressId) removeNotification(progressId);
      // Any end but a decline leaves the build spent or dead.
      if (!declined) {
        refreshIckb();
      }
      setSend({ busy: false, sent: false });
    }
  };
}

export function useConversionPreview(
  state: IckbState,
  direction: ickb.ConversionDirection,
  amount: bigint,
) {
  const signer = ccc.useSigner();
  const send = useSend();
  const frozen = send.busy || state.readAt < send.at;
  const lockedLabel = send.sent ? "ickbRequest.toBeConfirmed" : send.busy ? "ickbRequest.signing" : "ickbTxInfo.previewLoading";
  // Zero collects, the same transaction from either tab.
  const way = amount > ccc.Zero ? direction : "ckb-to-ickb";
  const id = `${way}/${amount}`;
  const { data: shown } = useQuery({
    queryKey: ["ickbPreview", id, state.readAt],
    // Busy freezes too: a build startSend cancelled would rerun when the wallet returns focus.
    queryFn:
      signer && !frozen
        ? async () => ({
            id,
            state,
            // Caught, or an older build would show during the retries and again at the next read.
            built: await ickb.buildConversionTransaction(signer, state, way, amount).catch((error: unknown) => {
              console.error(error);
              return undefined;
            }),
          })
        : skipToken,
    // Rebuilding on focus could fail beside the build shown.
    staleTime: Infinity,
    placeholderData: (previous) => (previous?.built && previous.id === id ? previous : undefined),
  });
  return {
    shown,
    locked: send.busy || (shown?.state ?? state).readAt < send.at,
    lockedLabel,
  };
}

export function failureLabel(
  t: TFunction,
  shown: ReturnType<typeof useConversionPreview>["shown"],
  direction: ickb.ConversionDirection,
) {
  if (!shown) {
    return <ButtonLoadingContent>{t("ickbTxInfo.previewLoading")}</ButtonLoadingContent>;
  }
  const { built } = shown;
  if (!built) {
    return t("ickbTxInfo.previewUnavailable");
  }
  if (built.ok) {
    return undefined;
  }
  switch (built.reason) {
    case "amount-too-small":
      return t("ickbTxInfo.amountTooSmall", {
        minimum: exactText(built.minimum),
        unit: directionUnits[direction][0],
      });
    case "insufficient-ckb":
      return t("ickbTxInfo.insufficientBalance", { unit: "CKB" });
    case "insufficient-ickb":
      return t("ickbTxInfo.insufficientBalance", { unit: "iCKB" });
    case "exceeds-one-transaction":
      // ickbConvertible is the bound the SDK checks.
      return t("ickbTxInfo.amountTooLarge", { max: exactText(shown.state.ickbConvertible), unit: "iCKB" });
    case "exceeds-buy-limit": {
      // At zero, the wallet's own unfilled buys take the whole limit.
      const max = shown.state.ckbConvertible;
      return max > ccc.Zero
        ? t("ickbTxInfo.amountTooLarge", { max: exactText(max), unit: "CKB" })
        : t("ickbTxInfo.waitForOwnBuys");
    }
    case "nothing-to-collect":
      return t("ickbActiveOrders.nothingToCollect");
    case "insufficient-capacity":
      return t("ickbTxInfo.insufficientCapacity");
    case "inputs-pending":
      return <ButtonLoadingContent>{t("ickbTxInfo.inputsPending")}</ButtonLoadingContent>;
    default:
      return built satisfies never;
  }
}
