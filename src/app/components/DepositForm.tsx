import React, { useCallback, useEffect, useRef, useState  } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { useNotification } from "@/context/NotificationProvider";
import { useTranslation } from "react-i18next";
import { refreshIckb } from "@/cores/ickb";
import { groupDigits, sanitizeNumericInput } from "@/utils/stringUtils";
import { clearCacheOnUnknownInput, formatError } from "@/utils/errorUtils";
import { useGetExplorerLink } from "@/hooks/Explorer";
import { ButtonLoadingContent } from "./ButtonLoadingContent";

const DepositForm: React.FC = () => {
  const [amount, setAmount] = useState<string>("");
  const [transactionFee, setTransactionFee] = useState<string>("-");
  const [balance, setBalance] = useState<string>("-");
  const [transTbc, setTransTbc] = useState<boolean>(false);
  const [depositPending, setDepositPending] = useState<boolean>(false);
  const [showMaxBalanceHint, setShowMaxBalanceHint] = useState<boolean>(false);
  const signer = ccc.useSigner();
  // The wallet connected now and the newest balance read: a read that finishes after a wallet
  // switch, or after a newer read started, must not replace the balance shown. A send that
  // confirms after a switch skips its read, so it cannot outdate the new wallet's read.
  const signerNow = useRef(signer);
  signerNow.current = signer;
  const lastRead = useRef(0);

  const refreshBalance = useCallback(async () => {
    if (!signer || signerNow.current !== signer) return;
    const read = ++lastRead.current;
    const next = await signer
      .getBalance()
      .then((balance) => ccc.fixedPointToString(balance), () => "-");
    if (signerNow.current === signer && lastRead.current === read) setBalance(next);
  }, [signer]);
  const { showNotification, removeNotification } = useNotification();
  const { withTx } = useGetExplorerLink();
  const { t } = useTranslation();

  useEffect(() => {
    if (!signer) return;

    (async () => {
      try {
        const { script: lock } = await signer.getRecommendedAddressObj();
        const tx = ccc.Transaction.from({
          outputs: [
            {
              capacity: ccc.fixedPointFrom(amount),
              lock,
              type: await ccc.Script.fromKnownScript(
                signer.client,
                ccc.KnownScript.NervosDao,
                "0x"
              ),
            },
          ],
          outputsData: ["00".repeat(8)],
        });
        await tx.addCellDepsOfKnownScripts(
          signer.client,
          ccc.KnownScript.NervosDao
        );

        await tx.completeInputsByCapacity(signer);
        await tx.completeFeeBy(signer);
        setTransactionFee(
          ccc.fixedPointToString(
            (await tx.getInputsCapacity(signer.client)) -
            tx.getOutputsCapacity()
          )
        );
      } catch {
        setTransactionFee("-");
      }
    })();
  }, [signer, amount]);

  const handleDeposit = async () => {
    if (!signer || transTbc) {
      return;
    }

    setTransTbc(true);
    setDepositPending(false);
    let progressId: string | undefined;
    let txHash: string | undefined;

    try {
      const { script: lock } = await signer.getRecommendedAddressObj();
      const tx = ccc.Transaction.from({
        outputs: [
          {
            lock,
            type: await ccc.Script.fromKnownScript(
              signer.client,
              ccc.KnownScript.NervosDao,
              "0x"
            ),
          },
        ],
        outputsData: ["00".repeat(8)],
      });
      await tx.addCellDepsOfKnownScripts(
        signer.client,
        ccc.KnownScript.NervosDao
      );
      if (tx.outputs[0].capacity > ccc.fixedPointFrom(amount)) {
        showNotification(
          "error",
          t("notifications.minimalDepositAmount", {
            amount: ccc.fixedPointToString(tx.outputs[0].capacity),
          })
        );
        return;
      }
      tx.outputs[0].capacity = ccc.fixedPointFrom(amount);
      await tx.completeInputsByCapacity(signer);
      await tx.completeFeeBy(signer);
      txHash = await signer
        .sendTransaction(tx)
        .catch(clearCacheOnUnknownInput(signer.client));
      progressId = showNotification(
        "progress",
        withTx("notifications.pendingTransaction", txHash)
      );
      setDepositPending(true);
      await signer.client.waitTransaction(txHash);
      showNotification("success", withTx("notifications.committed", txHash));
      setAmount("");
      setShowMaxBalanceHint(false);
      // Not awaited: the deposit is already confirmed, so a failed or slow balance read must neither
      // report it as failed nor keep the form in progress.
      void refreshBalance();
    } catch (error) {
      // CCC stops waiting after a minute, while the sent transaction may still confirm. Clearing the
      // amount keeps a retry, which would build on the first send's change and send twice, from
      // being one click away.
      if (txHash && error instanceof ccc.ErrorClientWaitTransactionTimeout) {
        showNotification("warning", withTx("notifications.stillPending", txHash));
        setAmount("");
        setShowMaxBalanceHint(false);
      } else {
        showNotification(
          "error",
          formatError(error)
        );
      }
    } finally {
      if (progressId) removeNotification(progressId);
      if (progressId) refreshIckb();
      setTransTbc(false);
      setDepositPending(false);
    }
  };

  useEffect(() => {
    void refreshBalance();
  }, [refreshBalance]);

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = sanitizeNumericInput(e.target.value);

    if (balance !== "-" && ccc.fixedPointFrom(value) > ccc.fixedPointFrom(balance)) {
      handleMax();
      return;
    }

    setAmount(value);
    setShowMaxBalanceHint(false);
  };

  const handleMax = async () => {
    // The end of a send clears the amount, so the amount stays fixed until then rather than lose
    // a draft typed meanwhile.
    if (!signer || transTbc) return;
    const { script: lock } = await signer.getRecommendedAddressObj();
    const tx = ccc.Transaction.from({
      outputs: [
        {
          lock,
          type: await ccc.Script.fromKnownScript(
            signer.client,
            ccc.KnownScript.NervosDao,
            "0x"
          ),
        },
      ],
      outputsData: ["00".repeat(8)],
    });
    await tx.addCellDepsOfKnownScripts(
      signer.client,
      ccc.KnownScript.NervosDao
    );
    await tx.completeInputsAll(signer);
    await tx.completeFeeChangeToOutput(signer, 0);
    const amount = ccc.fixedPointToString(tx.outputs[0].capacity);
    setAmount(amount);
    setShowMaxBalanceHint(true);
  };

  return (
    <div className="bg-gray-800 rounded-lg p-6">

      <h2 className="text-2xl font-play font-bold mb-4">
        {t("depositForm.depositToNervosDAO")}
      </h2>
      <p className="text-gray-400 mb-2">{t("depositForm.availableCkb")}</p>
      <p className="text-3xl font-bold font-play mb-4">{groupDigits(balance)} CKB</p>

      <div className='relative flex items-center mb-4'>
        <input className="w-full text-left border-white/10 focus:border-cyan-500 bg-white/5 hover:bg-white/10 focus:bg-white/5 rounded text-base p-3 pr-16 disabled:opacity-50"
          type="text"
          inputMode="decimal"
          disabled={transTbc}
          onChange={handleAmountChange}
          value={amount}
          placeholder={t("depositForm.enterAmount")} />

        <span className={`absolute right-0 p-3 flex items-center text-teal-500 ${transTbc ? "opacity-50" : "cursor-pointer"}`} onClick={handleMax}>
          {t("common.max")}
        </span>

      </div>
      {showMaxBalanceHint && <p className="text-gray-400 text-sm mb-4 -mt-3">
        {t("depositForm.maxBalanceHint")}
      </p>}

      <div className="flex justify-between border-t border-white/20 pt-4">
        <span>{t("depositForm.transactionFee")}</span>
        <span>{groupDigits(transactionFee)} CKB</span>
      </div>

      <button
        onClick={handleDeposit}
        className="mt-4 flex h-12 w-full items-center justify-center rounded-lg bg-btn-gradient font-bold text-body-2 text-gray-800 transition duration-200 hover:bg-btn-gradient-hover disabled:opacity-50 disabled:hover:bg-btn-gradient"
        disabled={(() => {
          // try {
          //   ccc.numFrom(amount);
          // } catch (error) {
          //   return true;
          // }
          return amount === "" || amount === "0" || !!transTbc;
        })()}
      >
        {transTbc ? (
          <ButtonLoadingContent>
            {depositPending
              ? t("depositForm.pending")
              : t("depositForm.toBeConfirmed")}
          </ButtonLoadingContent>
        ) : (
          t("depositForm.deposit")
        )}
      </button>

    </div>
  );
};

export default DepositForm;
