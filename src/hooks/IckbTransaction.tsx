"use client";

import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Trans, useTranslation } from "react-i18next";
import { useNotification } from "@/context/NotificationProvider";
import { directionUnits, readMoment, refreshIckb, setSend, startSend, useSend } from "@/cores/ickb";
import type { TFunction } from "i18next";
import { ButtonLoadingContent } from "@/app/components/ButtonLoadingContent";
import { formatError } from "@/utils/errorUtils";
import { exactText } from "@/cores/ickbFigures";
import { useGetExplorerLink } from "@/hooks/Explorer";
import { truncateString } from "@/utils/stringUtils";

// The SDK's watch has no timeout of its own; breaking its loop cancels it.
const WATCH_LIMIT_MS = 10 * 60 * 1000;

type Built = Extract<ickb.ConversionTransactionResult, { ok: true }>;

/** True once committed or still pending at the watch limit; false keeps the amount for a retry. */
export function useConvert() {
  const signer = ccc.useSigner();
  const { t } = useTranslation();
  const { showNotification, removeNotification } = useNotification();
  const { explorerTransaction } = useGetExplorerLink();
  const withTx = (key: string, hash: string) => (
    <Trans
      i18nKey={key}
      values={{ hash: truncateString(hash, 6, 4) }}
      components={{ tx: explorerTransaction(hash) }}
    />
  );

  return async (built: Built) => {
    if (!signer) {
      return false;
    }
    startSend();
    let progressId: string | undefined;
    // Once only: every pending step reads the same, and showing each would flicker every 10 s.
    const progress = (hash: string) => {
      progressId ??= showNotification("progress", withTx("ickbTx.pending", hash));
    };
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
          progress(hash);
          if (Date.now() - sentAt >= WATCH_LIMIT_MS) {
            showNotification("warning", withTx("ickbTx.stillPending", hash));
            wentThrough = true;
            break;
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
  state: ickb.State,
  direction: ickb.ConversionDirection,
  amount: bigint,
) {
  const signer = ccc.useSigner();
  const send = useSend();
  const frozen = send.busy || readMoment(state) < send.at;
  const lockedLabel = send.sent ? "ickbRequest.toBeConfirmed" : send.busy ? "ickbRequest.signing" : "ickbTxInfo.previewLoading";
  // Zero collects, the same transaction from either tab.
  const way = amount > ccc.Zero ? direction : "ckb-to-ickb";
  const id = `${way}/${amount}`;
  const { data: shown } = useQuery({
    queryKey: ["ickbPreview", id, readMoment(state)],
    // Busy freezes too: a build startSend cancelled would rerun when the wallet returns focus.
    queryFn:
      signer && !frozen
        ? async () => ({
            id,
            state,
            // A result, not a query error, so the next placeholder never brings back an older build.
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
    locked: send.busy || readMoment(shown?.state ?? state) < send.at,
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
        minimum: exactText(roundToTwoDigits(built.minimum, true)),
        unit: directionUnits[direction][0],
      });
    case "insufficient-ckb":
      return t("ickbTxInfo.insufficientCkb");
    case "insufficient-ickb":
      return t("ickbTxInfo.insufficientIckb");
    case "exceeds-one-transaction":
      // ickbConvertible is the bound the SDK checks.
      return t("ickbTxInfo.exceedsOneTransaction", {
        max: exactText(roundToTwoDigits(shown.state.ickbConvertible, false)),
      });
    case "exceeds-buy-limit": {
      // At zero, the wallet's own unfilled buys take the whole limit.
      const max = roundToTwoDigits(shown.state.ckbConvertible, false);
      return max > ccc.Zero
        ? t("ickbTxInfo.exceedsBuyLimit", { max: exactText(max) })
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

/** Two significant digits: a minimum rounds up, a Max down, so each still holds. */
function roundToTwoDigits(amount: bigint, up: boolean): bigint {
  // BigInt(10), not a literal: the ES2017 target has none.
  const unit = BigInt(10) ** BigInt(Math.max(amount.toString().length - 2, 0));
  return ((amount + (up ? unit - ccc.One : ccc.Zero)) / unit) * unit;
}
