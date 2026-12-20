"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { useTranslation } from "react-i18next";
import { refreshIckb } from "@/cores/ickb";
import { useNotification } from "@/context/NotificationProvider";
import { groupDigits, sanitizeNumericInput } from "@/utils/stringUtils";
import { clearCacheOnUnknownInput, formatError } from "@/utils/errorUtils";
import { useGetExplorerLink } from "@/hooks/Explorer";
import { ButtonLoadingContent } from "./ButtonLoadingContent";

// The deployed xUDT script, which every iCKB send runs, fails a transaction with more than 2,048
// inputs of any lock or type:
// https://github.com/nervosnetwork/ckb-production-scripts/blob/abdcb117/c/xudt_rce.c#L42
const ICKB_MAX_INPUTS = 2048;

// The iCKB cells a send spends, and so Max: the first 2,048 the indexer returns. The length range
// makes the type match exact; the filter alone matches a prefix.
async function findIckbCells(signer: ccc.Signer) {
  const size = ickb.UDT.occupiedSize;
  const cells: ccc.Cell[] = [];
  let balance = ccc.Zero;
  for await (const cell of signer.findCells(
    { script: ickb.UDT, scriptLenRange: [size, size + 1], outputDataLenRange: [16, 0xffffffff] },
    true,
  )) {
    cells.push(cell);
    balance += ccc.udtBalanceFrom(cell.outputData);
    if (cells.length === ICKB_MAX_INPUTS) break;
  }
  return { cells, balance };
}

const Transfer: React.FC = () => {
  const signer = ccc.useSigner();
  const { client } = ccc.useCcc();
  const { t } = useTranslation();
  const { showNotification, removeNotification } = useNotification();
  const { withTx } = useGetExplorerLink();
  const [address, setAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [balance, setBalance] = useState("-");
  const [transactionFee, setTransactionFee] = useState("-");
  const [cellSpace, setCellSpace] = useState("-");
  const [addressError, setAddressError] = useState("");
  const [amountError, setAmountError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [showMaxBalanceHint, setShowMaxBalanceHint] = useState(false);
  // Plain xUDT handling with only ickb.UDT from the SDK, on purpose, as an example for apps that
  // hold or send iCKB without converting it:
  // https://github.com/ickb/stack/tree/master/sdk#use-ickb-as-a-token
  const [unit, setUnit] = useState<"CKB" | "iCKB">("CKB");
  const [ickbBalance, setIckbBalance] = useState<ccc.Num>();
  const ickbAvailable = ickbBalance !== undefined ? ccc.fixedPointToString(ickbBalance) : "-";
  // The tab shown now: a CKB Max that finishes after a switch must not fill the iCKB amount.
  const unitNow = useRef(unit);
  unitNow.current = unit;

  // The newest balance read of each unit: a read that finishes after a newer one started must not
  // replace the balance shown. A wallet switch remounts the page (its key in AppLayout), so a late
  // read of the old wallet lands on the discarded copy.
  const lastRead = useRef(0);
  const lastIckbRead = useRef(0);

  const refreshBalance = useCallback(async () => {
    if (!signer) return;
    const read = ++lastRead.current;
    const next = await signer
      .getBalance()
      .then((balance) => ccc.fixedPointToString(balance), () => "-");
    if (lastRead.current === read) setBalance(next);
  }, [signer]);

  useEffect(() => {
    void refreshBalance();
  }, [refreshBalance]);

  const refreshIckbBalance = useCallback(async () => {
    if (!signer) return;
    const read = ++lastIckbRead.current;
    let next: ccc.Num | undefined;
    try {
      next = (await findIckbCells(signer)).balance;
    } catch {
      next = undefined;
    }
    if (lastIckbRead.current === read) setIckbBalance(next);
  }, [signer]);

  useEffect(() => {
    if (unit === "iCKB") void refreshIckbBalance();
  }, [refreshIckbBalance, unit]);

  const getRecipient = useCallback(async () => {
    if (!address.trim()) {
      throw new Error(t("transferForm.recipientRequired"));
    }
    return ccc.Address.fromString(address.trim(), client);
  }, [address, client, t]);

  const buildTransaction = useCallback(async () => {
    if (!signer) throw new Error(t("transferForm.walletUnavailable"));
    const recipient = await getRecipient();
    if (unit === "iCKB") {
      const value = ccc.fixedPointFrom(amount);
      // "0." passes the text guards; a zero iCKB send would still move a cell's CKB.
      if (value === ccc.Zero) {
        throw new Error(t("transferForm.amountRequired"));
      }
      // Scanned again, since the cells may have changed since Max. Every scanned cell goes in, not
      // only enough for the amount: the input count never depends on the order in which CCC
      // completes inputs, while each send consolidates the iCKB cells, zero-amount ones included.
      // The fee stays within the limit: each iCKB input carries its occupied capacity, about 146
      // CKB with the default lock, while the send outputs only two iCKB cells, so completeFeeBy
      // adds plain cells only when few iCKB cells go in.
      const { cells, balance } = await findIckbCells(signer);
      if (balance < value) {
        throw new ccc.ErrorTransactionInsufficientCoin(value - balance, ickb.UDT);
      }
      const tx = ccc.Transaction.default();
      for (const cell of cells) {
        tx.addInput(cell);
      }
      // No capacity: CCC fills the occupied size, CKB the recipient receives with the iCKB.
      tx.addOutput({ lock: recipient.script, type: ickb.UDT }, ccc.numLeToBytes(value, 16));
      await tx.addCellDepsOfKnownScripts(signer.client, ccc.KnownScript.XUdt);
      const change = balance - value;
      if (change > ccc.Zero) {
        const { script: lock } = await signer.getRecommendedAddressObj();
        tx.addOutput({ lock, type: ickb.UDT }, ccc.numLeToBytes(change, 16));
      }
      await tx.completeFeeBy(signer);
      return tx;
    }
    const capacity = ccc.fixedPointFrom(amount);
    const output = ccc.CellOutput.from({ capacity, lock: recipient.script });
    const minimalCapacity = ccc.fixedPointFrom(output.occupiedSize);

    if (capacity < minimalCapacity) {
      throw new Error(
        t("transferForm.minimumAmount", {
          amount: ccc.fixedPointToString(minimalCapacity),
        }),
      );
    }

    const tx = ccc.Transaction.from({ outputs: [output] });
    await tx.completeInputsByCapacity(signer);
    await tx.completeFeeBy(signer);
    return tx;
  }, [amount, getRecipient, signer, t, unit]);

  // Debounce transaction building to validate the recipient/amount and estimate the fee before sending.
  useEffect(() => {
    if (!signer || !address.trim() || !amount || amount === "0") {
      setTransactionFee("-");
      setCellSpace("-");
      return;
    }

    setTransactionFee("-");
    setCellSpace("-");
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        await getRecipient();
        if (!cancelled) setAddressError("");
        const tx = await buildTransaction();
        const fee =
          (await tx.getInputsCapacity(signer.client)) - tx.getOutputsCapacity();
        if (!cancelled) {
          setTransactionFee(ccc.fixedPointToString(fee));
          setCellSpace(ccc.fixedPointToString(tx.outputs[0].capacity));
          setAmountError("");
        }
      } catch (error) {
        if (cancelled) return;

        setTransactionFee("-");
        try {
          await getRecipient();
          const message = formatError(error);
          setAmountError(
            unit === "iCKB" && error instanceof ccc.ErrorTransactionInsufficientCoin
              ? t("ickbTxInfo.insufficientIckb")
              : unit === "iCKB" && error instanceof ccc.ErrorTransactionInsufficientCapacity
                ? t("ickbTxInfo.insufficientCapacity")
                : /insufficient|not enough capacity/i.test(message)
                  ? t("transferForm.insufficientBalanceWithFee")
                  : message,
          );
        } catch {
          setAddressError(t("transferForm.invalidAddress"));
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [address, amount, buildTransaction, getRecipient, signer, t, unit]);

  const validateAddress = async () => {
    if (!address.trim()) {
      setAddressError(t("transferForm.recipientRequired"));
      return false;
    }
    try {
      await getRecipient();
      setAddressError("");
      return true;
    } catch {
      setAddressError(t("transferForm.invalidAddress"));
      return false;
    }
  };

  const handleAmountChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = sanitizeNumericInput(event.target.value);
    if (unit === "iCKB") {
      // The fee is paid in CKB, so all of the iCKB can go.
      setAmountError(ickbBalance !== undefined && ccc.fixedPointFrom(value) > ickbBalance ? t("ickbTxInfo.insufficientIckb") : "");
    } else if (balance !== "-" && ccc.fixedPointFrom(value) >= ccc.fixedPointFrom(balance)) {
      setAmountError(t("transferForm.insufficientBalanceWithFee"));
    } else {
      setAmountError("");
    }
    setAmount(value);
    setShowMaxBalanceHint(false);
  };

  const handleMax = async () => {
    // The end of a send clears the amount, so the amount stays fixed until then rather than lose
    // a draft typed meanwhile.
    if (!signer || isSubmitting) return;
    if (unit === "iCKB") {
      if (ickbAvailable !== "-") setAmount(ickbAvailable);
      setAmountError("");
      return;
    }
    if (!(await validateAddress())) return;

    try {
      const recipient = await getRecipient();
      const tx = ccc.Transaction.from({
        outputs: [{ capacity: 0, lock: recipient.script }],
      });
      await tx.completeInputsAll(signer);
      await tx.completeFeeChangeToOutput(signer, 0);
      if (unitNow.current !== "CKB") return;
      const maxAmount = ccc.fixedPointToString(tx.outputs[0].capacity);
      setAmount(maxAmount);
      setAmountError("");
      setShowMaxBalanceHint(true);
    } catch (error) {
      showNotification("error", formatError(error));
    }
  };

  const handleTransfer = async () => {
    if (!signer || isSubmitting) return;
    if (!(await validateAddress())) return;
    if (!amount || amount === "0") {
      setAmountError(t("transferForm.amountRequired"));
      return;
    }

    setIsSubmitting(true);
    let progressId: string | undefined;
    let txHash: string | undefined;
    try {
      const tx = await buildTransaction();
      txHash = await signer
        .sendTransaction(tx)
        .catch(clearCacheOnUnknownInput(signer.client));
      progressId = showNotification(
        "progress",
        withTx("notifications.pendingTransaction", txHash),
      );
      setIsPending(true);
      await signer.client.waitTransaction(txHash);
      showNotification("success", withTx("notifications.committed", txHash));
      setAmount("");
      setTransactionFee("-");
      setShowMaxBalanceHint(false);
      // Not awaited: the transfer is already confirmed, so a failed or slow balance read must neither
      // report it as failed nor keep the form in progress.
      void refreshBalance();
      if (unit === "iCKB") void refreshIckbBalance();
    } catch (error) {
      // CCC stops waiting after a minute, while the sent transaction may still confirm. Clearing the
      // amount keeps a retry, which would build on the first send's change and send twice, from
      // being one click away.
      if (txHash && error instanceof ccc.ErrorClientWaitTransactionTimeout) {
        showNotification("warning", withTx("notifications.stillPending", txHash));
        setAmount("");
        setShowMaxBalanceHint(false);
      } else {
        showNotification("error", formatError(error));
      }
    } finally {
      if (progressId) removeNotification(progressId);
      if (progressId) refreshIckb();
      setIsSubmitting(false);
      setIsPending(false);
    }
  };

  return (
    <div className="flex flex-grow justify-center">
      <div className="bg-gray-800 rounded-lg p-6 w-full max-w-2xl self-start">
        <h2 className="text-2xl font-play font-bold mb-4">
          {t(unit === "CKB" ? "transferForm.sendCkb" : "transferForm.sendIckb")}
        </h2>
        <div role="tablist" className="flex gap-1 p-1 mb-6 font-play bg-gray-900 border border-white/10 rounded-lg">
          {(["CKB", "iCKB"] as const).map((u) => (
            <button
              key={u}
              type="button"
              role="tab"
              aria-selected={unit === u}
              disabled={isSubmitting}
              className={`basis-1/2 h-12 rounded-md text-sm sm:text-base transition duration-200 ${unit === u
                ? "bg-btn-gradient text-gray-800 font-bold shadow-[0_0_8px_0_rgba(71,255,246,0.4)]"
                : "text-gray-400 enabled:hover:text-white enabled:hover:bg-white/10 disabled:opacity-50"}`}
              onClick={() => {
                setUnit(u);
                setAmount("");
                setAmountError("");
                setShowMaxBalanceHint(false);
              }}
            >
              {u}
            </button>
          ))}
        </div>
        <p className="text-gray-400 mb-2">{t(unit === "CKB" ? "transferForm.availableCkb" : "transferForm.availableIckb")}</p>
        <p className="text-3xl font-bold font-play mb-6">{groupDigits(unit === "CKB" ? balance : ickbAvailable)} {unit}</p>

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
            setShowMaxBalanceHint(false);
          }}
          onBlur={validateAddress}
          placeholder={t("transferForm.enterRecipientAddress")}
          autoComplete="off"
          spellCheck={false}
        />
        {addressError && (
          <p className="text-red-300 text-sm mt-2">{addressError}</p>
        )}

        <label
          className="block text-gray-400 mt-5 mb-2"
          htmlFor="transfer-amount"
        >
          {t("transferForm.amount")}
        </label>
        <div className="relative flex items-center">
          <input
            id="transfer-amount"
            className="w-full text-left border-white/10 focus:border-cyan-500 bg-white/5 hover:bg-white/10 focus:bg-white/5 rounded text-base p-3 pr-20 disabled:opacity-50"
            type="text"
            inputMode="decimal"
            disabled={isSubmitting}
            onChange={handleAmountChange}
            value={amount}
            placeholder={t("transferForm.enterAmount")}
          />
          <span
            className={`absolute right-0 p-3 flex items-center text-teal-500 ${isSubmitting ? "opacity-50" : "cursor-pointer"}`}
            onClick={handleMax}
          >
            {t("common.max")}
          </span>
        </div>
        {amountError && (
          <p className="text-red-300 text-sm mt-2">{amountError}</p>
        )}
        {showMaxBalanceHint && (
          <p className="text-gray-400 text-sm mt-2">
            {t("transferForm.maxBalanceHint")}
          </p>
        )}

        <div className="flex justify-between border-t border-white/20 pt-4 mt-5">
          <span>{t("transferForm.transactionFee")}</span>
          <span>{groupDigits(transactionFee)} CKB</span>
        </div>
        {unit === "iCKB" && (
          <div className="flex justify-between gap-4 mt-2 text-gray-400">
            <span>{t("transferForm.cellSpace")}</span>
            <span className="whitespace-nowrap">{groupDigits(cellSpace)} CKB</span>
          </div>
        )}

        <button
          onClick={handleTransfer}
          className="mt-4 flex h-12 w-full items-center justify-center rounded-lg bg-btn-gradient font-bold text-body-2 text-gray-800 transition duration-200 hover:bg-btn-gradient-hover disabled:opacity-50 disabled:hover:bg-btn-gradient"
          disabled={
            !address.trim() ||
            !amount ||
            amount === "0" ||
            !!addressError ||
            !!amountError ||
            transactionFee === "-" ||
            isSubmitting
          }
        >
          {isSubmitting ? (
            <ButtonLoadingContent>
              {isPending
                ? t("transferForm.pending")
                : t("transferForm.toBeConfirmed")}
            </ButtonLoadingContent>
          ) : (
            t("transferForm.send")
          )}
        </button>
      </div>
    </div>
  );
};

export default Transfer;
