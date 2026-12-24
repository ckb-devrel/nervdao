"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { identityKey, refreshIckb } from "@/cores/ickb";
import { useNotification } from "@/context/NotificationProvider";
import { sanitizeNumericInput } from "@/utils/stringUtils";
import { exactText } from "@/cores/ickbFigures";
import { formatError } from "@/utils/errorUtils";
import { useGetExplorerLink } from "@/hooks/Explorer";
import { ButtonLoadingContent } from "./ButtonLoadingContent";

// Plain xUDT handling with only ickb.UDT from the SDK, on purpose, as an example for apps that
// hold or send iCKB without converting it:
// https://github.com/ickb/stack/tree/master/sdk#use-ickb-as-a-token

// The deployed xUDT script, which every iCKB send runs, fails a transaction with more than 2,048
// inputs of any lock or type:
// https://github.com/nervosnetwork/ckb-production-scripts/blob/abdcb117/c/xudt_rce.c#L42
const MAX_INPUTS = 2048;

// The most the CKB node's sample configuration recommends serving per request:
// https://github.com/nervosnetwork/ckb/blob/91b97ab5/resource/ckb.toml#L290-L295
const PAGE_SIZE = 400;

// The iCKB cells a send spends, and so Max: the first 2,048 the indexer returns.
async function findIckbCells(signer: ccc.Signer) {
  const cells: ccc.Cell[] = [];
  let balance = ccc.Zero;
  for await (const cell of signer.findCells(
    { ...ccc.ClientIndexerSearchKeyFilter.exactScript(ickb.UDT), outputDataLenRange: [16, 0xffffffff] },
    true,
    undefined,
    PAGE_SIZE,
  )) {
    cells.push(cell);
    balance += ccc.udtBalanceFrom(cell.outputData);
    if (cells.length === MAX_INPUTS) break;
  }
  return { cells, balance };
}

async function buildIckbSend(signer: ccc.Signer, recipient: ccc.Address, value: ccc.Num) {
  // Scanned again, since the cells may have changed since Max. Every scanned cell goes in, not
  // only enough for the amount, so each send consolidates them.
  // Their own capacity then pays the fee: completeFeeBy adds plain cells, which count toward
  // MAX_INPUTS too, only when few iCKB cells go in.
  const { cells, balance } = await findIckbCells(signer);
  const change = balance - value;
  if (change < ccc.Zero) {
    throw new ccc.ErrorTransactionInsufficientCoin(-change, ickb.UDT);
  }
  const tx = ccc.Transaction.default();
  for (const cell of cells) {
    tx.addInput(cell);
  }
  // No capacity: CCC fills the occupied size, CKB the recipient receives with the iCKB.
  tx.addOutput({ lock: recipient.script, type: ickb.UDT }, ccc.numLeToBytes(value, 16));
  await tx.addCellDepsOfKnownScripts(signer.client, ccc.KnownScript.XUdt);
  if (change > ccc.Zero) {
    const { script: lock } = await signer.getRecommendedAddressObj();
    tx.addOutput({ lock, type: ickb.UDT }, ccc.numLeToBytes(change, 16));
  }
  await tx.completeFeeBy(signer);
  return tx;
}

const IckbTransfer: React.FC = () => {
  const signer = ccc.useSigner();
  const { client } = ccc.useCcc();
  const { t } = useTranslation();
  const { showNotification, removeNotification } = useNotification();
  const { withTx } = useGetExplorerLink();
  const [address, setAddress] = useState("");
  const [addressError, setAddressError] = useState("");
  const [amount, setAmount] = useState("");
  // What the amount and recipient typed now build to, or why they cannot; undefined until known.
  const [preview, setPreview] = useState<{ fee: ccc.Num; cellSpace: ccc.Num } | { error: string }>();
  const [sending, setSending] = useState<"toBeConfirmed" | "pending">();

  const { data: balance } = useQuery({
    // Under ickbState, so refreshIckb reloads it too after any send.
    queryKey: ["ickbState", identityKey(signer), "transferable"],
    queryFn: signer
      ? async ({ signal }) => {
          const { balance } = await findIckbCells(signer);
          signal.throwIfAborted();
          return balance;
        }
      : skipToken,
    gcTime: 0,
  });

  const value = ccc.fixedPointFrom(amount);
  // An emptied amount hides its preview at once, and with it Send: the effect clears it only later.
  const shown = value > ccc.Zero ? preview : undefined;
  const built = shown && "fee" in shown ? shown : undefined;
  // The balance answers at once, even without a recipient; the preview, built on a newer scan, wins.
  // Not during a send: its spent cells already lower the balance below its own amount.
  const amountError = !sending && (shown
    ? "error" in shown && shown.error
    : balance !== undefined && value > balance && t("ickbTxInfo.insufficientBalance", { unit: "iCKB" }));

  // The typed recipient, or undefined with the reason shown.
  const readRecipient = useCallback(async () => {
    const text = address.trim();
    if (!text) {
      setAddressError(t("transferForm.recipientRequired"));
      return;
    }
    try {
      const recipient = await ccc.Address.fromString(text, client);
      setAddressError("");
      return recipient;
    } catch {
      setAddressError(t("transferForm.invalidAddress"));
    }
  }, [address, client, t]);

  // Debounced: each preview scans the iCKB cells. A changed balance means changed cells, so it
  // rebuilds the preview too.
  useEffect(() => {
    setPreview(undefined);
    // No preview keeps Send disabled: a zero iCKB send would still move a cell's CKB.
    if (!signer || !address.trim() || value === ccc.Zero) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const recipient = await readRecipient();
      if (!recipient) return;
      try {
        const tx = await buildIckbSend(signer, recipient, value);
        const fee = await tx.getFee(signer.client);
        if (!cancelled) setPreview({ fee, cellSpace: tx.outputs[0].capacity });
      } catch (error) {
        if (cancelled) return;
        setPreview({
          error: error instanceof ccc.ErrorTransactionInsufficientCoin
            ? t("ickbTxInfo.insufficientBalance", { unit: "iCKB" })
            : error instanceof ccc.ErrorTransactionInsufficientCapacity
              ? t("ickbTxInfo.insufficientCapacity")
              : formatError(error),
        });
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [address, balance, readRecipient, signer, t, value]);

  const handleSend = async () => {
    if (!signer) return;
    setSending("toBeConfirmed");
    let progressId: string | undefined;
    let txHash: string | undefined;
    try {
      const recipient = await readRecipient();
      if (!recipient) return;
      const tx = await buildIckbSend(signer, recipient, value);
      txHash = await signer.sendTransaction(tx);
      progressId = showNotification("progress", withTx("notifications.pendingTransaction", txHash));
      setSending("pending");
      refreshIckb();
      await signer.client.waitTransaction(txHash);
      showNotification("success", withTx("notifications.committed", txHash));
      setAmount("");
    } catch (error) {
      // Sent, so it may still confirm: clearing the amount keeps a second send from being one click
      // away.
      if (txHash) {
        showNotification("warning", withTx("notifications.stillPending", txHash));
        setAmount("");
      } else {
        showNotification("error", formatError(error));
      }
    } finally {
      if (progressId) {
        removeNotification(progressId);
        refreshIckb();
      }
      setSending(undefined);
    }
  };

  return (
    <div className="flex flex-grow justify-center">
      <div className="bg-gray-800 rounded-lg p-6 w-full max-w-2xl self-start">
        <h2 className="text-2xl font-play font-bold mb-4">{t("transferForm.sendIckb")}</h2>
        <p className="text-gray-400 mb-2">{t("transferForm.availableIckb")}</p>
        <p className="text-3xl font-bold font-play mb-6">
          {balance === undefined ? "-" : exactText(balance)} iCKB
        </p>

        <label className="block text-gray-400 mb-2" htmlFor="recipient-address">
          {t("transferForm.recipientAddress")}
        </label>
        <input
          id="recipient-address"
          className="w-full border-white/10 focus:border-cyan-500 bg-white/5 hover:bg-white/10 focus:bg-white/5 rounded text-base p-3"
          type="text"
          value={address}
          onChange={(event) => {
            setAddress(event.target.value);
            setAddressError("");
          }}
          onBlur={readRecipient}
          placeholder={t("transferForm.enterRecipientAddress")}
          autoComplete="off"
          spellCheck={false}
        />
        {addressError && <p className="text-red-300 text-sm mt-2">{addressError}</p>}

        <label className="block text-gray-400 mt-5 mb-2" htmlFor="transfer-amount">
          {t("transferForm.amount")}
        </label>
        <div className="relative flex items-center">
          <input
            id="transfer-amount"
            className="w-full text-left border-white/10 focus:border-cyan-500 bg-white/5 hover:bg-white/10 focus:bg-white/5 rounded text-base p-3 pr-20 disabled:opacity-50"
            type="text"
            inputMode="decimal"
            // The end of a send clears the amount, so it stays fixed until then.
            disabled={!!sending}
            onChange={(event) => setAmount(sanitizeNumericInput(event.target.value))}
            value={amount}
            placeholder={t("transferForm.enterAmount")}
          />
          <span
            className={`absolute right-0 p-3 flex items-center text-teal-500 ${sending ? "opacity-50" : "cursor-pointer"}`}
            onClick={() => {
              // The fee is paid in CKB, so all of the iCKB can go.
              if (!sending && balance !== undefined) setAmount(ccc.fixedPointToString(balance));
            }}
          >
            {t("common.max")}
          </span>
        </div>
        {amountError && <p className="text-red-300 text-sm mt-2">{amountError}</p>}

        <div className="flex justify-between border-t border-white/20 pt-4 mt-5">
          <span>{t("transferForm.transactionFee")}</span>
          <span>{built ? exactText(built.fee) : "-"} CKB</span>
        </div>
        <div className="flex justify-between gap-4 mt-2 text-gray-400">
          <span>{t("transferForm.cellSpace")}</span>
          <span className="whitespace-nowrap">
            {built ? exactText(built.cellSpace) : "-"} CKB
          </span>
        </div>

        <button
          onClick={handleSend}
          className="mt-4 flex h-12 w-full items-center justify-center rounded-lg bg-btn-gradient font-bold text-body-2 text-gray-800 transition duration-200 hover:bg-btn-gradient-hover disabled:opacity-50 disabled:hover:bg-btn-gradient"
          disabled={!built || !!sending}
        >
          {sending ? (
            <ButtonLoadingContent>{t(`transferForm.${sending}`)}</ButtonLoadingContent>
          ) : (
            t("transferForm.send")
          )}
        </button>
      </div>
    </div>
  );
};

export default IckbTransfer;
