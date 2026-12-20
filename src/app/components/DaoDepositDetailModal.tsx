import { useGetExplorerLink } from "@/hooks/Explorer";
import { useNotification } from "@/context/NotificationProvider";
import { groupDigits, truncateString } from "@/utils/stringUtils";
import { clearCacheOnUnknownInput, formatError } from "@/utils/errorUtils";
import { ccc } from "@ckb-ccc/connector-react";
import React, { useEffect, useState } from "react";
import CircularProgress from "./CircularProgress";
import { useTranslation } from "react-i18next";
import { refreshIckb } from "@/cores/ickb";
import { ButtonLoadingContent } from "./ButtonLoadingContent";

interface DaoDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  cell:
    | [
        bigint,
        ccc.ClientTransactionResponse,
        ccc.ClientBlockHeader,
        [ccc.ClientTransactionResponse | undefined, ccc.ClientBlockHeader]
      ]
    | undefined;
  amount: string;
  profit: string;
  remainingDays: number;
  cycle: number;
  dao: ccc.Cell;
}

export function DaoDepositDetailModal({
  isOpen,
  onClose,
  remainingDays,
  cycle,
  cell,
  amount,
  profit,
  dao,
}: DaoDetailModalProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [transactionFee, setTransactionFee] = useState<string>("");
  const [createTime, setCreateTime] = useState<string>("");
  const [txHash, setTxHash] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const transaction = cell?.[1].transaction;

  const { index, withTx } = useGetExplorerLink();
  const { t } = useTranslation();

  const signer = ccc.useSigner();
  const { showNotification, removeNotification } = useNotification();

  const withdraw = async () => {
    if (!signer || !cell || isSubmitting) {
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const [_, _depositTx] = cell;
    if (!_depositTx.blockHash || !_depositTx.blockNumber) {
      showNotification("error", t("notifications.missingDepositBlockInfo"));
      return;
    }
    const { blockHash, blockNumber } = _depositTx;
    setIsSubmitting(true);
    setIsPending(false);
    let progressId: string | undefined;
    let result: string | undefined;

    try {
      const tx = ccc.Transaction.from({
        headerDeps: [blockHash],
        inputs: [{ previousOutput: dao.outPoint }],
        outputs: [dao.cellOutput],
        outputsData: [ccc.numLeToBytes(blockNumber, 8)],
      });
      await tx.addCellDepsOfKnownScripts(
        signer.client,
        ccc.KnownScript.NervosDao
      );
      await tx.completeInputsByCapacity(signer);
      await tx.completeFeeBy(signer);
      result = await signer
        .sendTransaction(tx)
        .catch(clearCacheOnUnknownInput(signer.client));
      progressId = showNotification(
        "progress",
        withTx("notifications.pendingTransaction", result)
      );
      setIsPending(true);
      await signer.client.waitTransaction(result);
      showNotification("success", withTx("notifications.committed", result));
    } catch (error) {
      // CCC stops waiting after a minute, while the sent transaction may still confirm.
      if (result && error instanceof ccc.ErrorClientWaitTransactionTimeout) {
        showNotification("warning", withTx("notifications.stillPending", result));
      } else {
        showNotification(
          "error",
          formatError(error)
        );
      }
    } finally {
      if (progressId) removeNotification(progressId);
      if (progressId) refreshIckb();
      setIsSubmitting(false);
      setIsPending(false);
    }
  };

  useEffect(() => {
    if (!transaction || !signer) {
      return;
    }
    (async () => {
      setTransactionFee(
        ccc.fixedPointToString(
          (await transaction.getInputsCapacity(signer.client)) -
            transaction.getOutputsCapacity()
        )
      );
      setIsLoading(false);
    })();
    const hash = transaction.hash();
    const timeStamp = cell?.[2].timestamp
      ? new Date(Number(cell?.[2].timestamp)).toLocaleString()
      : "-";
    setCreateTime(timeStamp);
    setTxHash(hash);
  }, [transaction, cell, signer]);

  if (!isOpen) {
    return undefined;
  }

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 max-h-[100vh] overscroll-none bg-black bg-opacity-50 flex items-center justify-center z-50"
      onClick={handleClose}
    >
      <div
        className="bg-gray-800 rounded-lg p-6 w-full max-w-md relative max-h-full overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 bg-gray-950 rounded-full p-2 text-gray-400 hover:text-white"
        >
          <img src="./svg/close.svg" alt="Close" width={18} height={18} />
        </button>

        <h2 className="text-2xl font-bold mb-4 font-play">{t("daoDepositModal.deposit")}</h2>

        <div className="flex flex-col items-center mb-4">
          <div className="bg-cyan-500 rounded-full p-2 mb-2">
            <img src="./svg/deposit.svg" alt="CKB" width={24} height={24} />
          </div>
          <div className="text-2xl font-play font-bold">{groupDigits(amount)} CKB</div>
        </div>

        <div className="bg-gray-700 rounded-lg p-4 mb-4">
          <div className="flex justify-between mb-2 font-work-sans">
            <span>{t("daoDepositModal.transactionFee")}</span>
            {isLoading ? (
              <span className="animate-pulse bg-gray-300 h-6 w-24 rounded"></span>
            ) : (
              <span>{groupDigits(transactionFee)} CKB</span>
            )}
          </div>
          <div className="flex justify-between font-work-sans">
            <span>{t("daoDepositModal.total")}</span>
            {isLoading ? (
              <span className="animate-pulse bg-gray-300 h-6 w-24 rounded"></span>
            ) : (
              <span>{groupDigits(ccc.fixedPointToString(ccc.fixedPointFrom(amount) + ccc.fixedPointFrom(transactionFee)))} CKB</span>
            )}
          </div>
        </div>

        <div className="mb-4">
          <div className="flex justify-between mb-2 font-work-sans">
            <span className="text-gray-400">{t("daoDepositModal.transactionHash")}</span>
            <span>{truncateString(txHash, 6, 4)} </span>
          </div>
          <div className="flex justify-between mb-2">
            <span className="text-gray-400">{t("daoDepositModal.depositedDate")}</span>
            <span> {createTime} </span>
          </div>
          <div className="flex justify-between mb-2">
            <span className="text-gray-400">{t("daoDepositModal.status")}</span>
            {cell?.[1].status === "committed" ? (
              <span className="bg-cyan-900 text-cyan-400 px-2 py-0.5 rounded text-xs flex items-center">
                {t("daoDepositModal.success")}
              </span>
            ) : (
              <span className="bg-orange-300 text-orange-800 px-2 py-0.5 rounded text-xs flex items-center">
                {t("daoDepositModal.pending")}
              </span>
            )}
          </div>
        </div>

        <div className="border-t border-gray-700 pt-4 mb-4">
          <div className="flex justify-between mb-2">
            <span className="text-gray-400">{t("daoDepositModal.currentCycle")}</span>
            <span>{t("daoDepositModal.cycleNum", { num: Math.ceil(cycle) })}</span>
          </div>
          <div className="flex justify-between mb-2">
            <span className="text-gray-400">{t("daoDepositModal.timeRemaining")}</span>
            <span className="flex items-center gap-2">
              <CircularProgress
                percentage={(3000 - remainingDays * 100) / 30}
                size={16}
                noText
                strokeWidth={2}
                progressColor="#00FAED"
              />
              {t("daoDepositModal.days", { num: Math.ceil(remainingDays) })}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">{t("daoDepositModal.estimatedCompensation")}</span>
            <span>{groupDigits(profit)} CKB</span>
          </div>
        </div>

        <button
          className="flex h-12 w-full items-center justify-center rounded-lg bg-btn-gradient font-bold text-body-2 text-gray-800 transition duration-200 hover:bg-btn-gradient-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-btn-gradient"
          onClick={withdraw}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ButtonLoadingContent>
              {isPending
                ? t("daoDepositModal.pending")
                : t("daoDepositModal.confirming")}
            </ButtonLoadingContent>
          ) : (
            t("daoDepositModal.redeem")
          )}
        </button>

        <a
          target="_blank"
          href={`${index}/transaction/${txHash}`}
          className="text-teal-400 hover:text-teal-300 flex items-center justify-center pt-4"
        >
          <svg
            className="w-4 h-4 mr-1"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
            />
          </svg>
          {t("daoDepositModal.viewOnExplorer")}
        </a>
      </div>
    </div>
  );
}
