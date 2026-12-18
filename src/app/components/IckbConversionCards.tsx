import { ickb } from "@ickb/sdk";
import { useTranslation } from "react-i18next";
import { useGetExplorerLink } from "@/hooks/Explorer";
import { ageOf, directionUnits, formatTime, readyIn } from "@/cores/ickb";
import { IckbDirection } from "./IckbUnit";
import { figureText } from "@/cores/ickbFigures";

function ConversionTopLine({
  direction,
  status,
  title,
}: {
  direction: ickb.ConversionDirection;
  status?: string;
  title?: string;
}) {
  return (
    <div className="flex flex-wrap justify-between items-center gap-x-3 gap-y-0.5 text-sm max-[389px]:text-xs text-gray-400">
      <IckbDirection direction={direction} stacked />
      {status && (
        <span className="whitespace-nowrap" title={title}>
          {status}
        </span>
      )}
    </div>
  );
}

export function IckbOngoingCard({ position }: { position: ickb.Position }) {
  const { t, i18n } = useTranslation();
  const { index } = useGetExplorerLink();
  const { txHash, direction, amount, collectable, progress } = position;
  const badgeColor = {
    none: "bg-purple-900 text-purple-400",
    some: "bg-linear-to-r from-purple-900 to-emerald-900 text-emerald-400",
    all: "bg-emerald-900 text-emerald-400",
  }[collectable];
  // The bar stays: the SDK counts a collectable part as done.
  const ready = position.collectable === "all" ? undefined : position;

  return (
    // Hover rings rather than lightens, so dim text keeps contrast.
    <a
      href={`${index}/transaction/${txHash}`}
      target="_blank"
      rel="noopener noreferrer"
      className="block bg-gray-800 rounded-lg p-3 transition-shadow hover:ring-1 hover:ring-white/20"
    >
      <ConversionTopLine
        direction={direction}
        status={
          ready &&
          t("ickbOrderItem.ready", {
            date: readyIn(ready.readyAt, i18n.language) ?? t(ready.isLate ? "ickbOrderItem.late" : "ickbOrderItem.anyMoment"),
          })
        }
        title={ready && formatTime(ready.readyAt)}
      />
      <div className="mt-1 flex flex-wrap justify-between items-center gap-x-3 gap-y-1">
        <span className="font-play text-lg font-bold text-white tabular-nums">
          {figureText(amount)} {directionUnits[direction][0]}
        </span>
        <span className={`whitespace-nowrap px-2 py-0.5 rounded text-xs ${badgeColor}`}>
          {t(`ickbOrderItem.${collectable}`)}
        </span>
      </div>
      <div className="mt-2 w-full bg-gray-700 rounded-full h-1">
        <div
          className={`${collectable === "none" ? "bg-purple-400" : "bg-emerald-400"} h-1 rounded-full`}
          style={{ width: `${progress * 100}%` }}
        />
      </div>
    </a>
  );
}

export function IckbCompletedCard({ entry }: { entry: ickb.HistoryEntry }) {
  const { t, i18n } = useTranslation();
  const { index } = useGetExplorerLink();
  const { txHash, direction, amount, createdAt } = entry;
  return (
    <a
      href={`${index}/transaction/${txHash}`}
      target="_blank"
      rel="noopener noreferrer"
      className="block bg-gray-800/50 rounded-lg px-3 py-2 transition-shadow hover:ring-1 hover:ring-white/20"
    >
      {/* The request's time, labelled: the history carries no completion time. */}
      <ConversionTopLine
        direction={direction}
        status={t("ickbHistoryOrders.requestedAgo", { age: ageOf(createdAt, i18n.language) })}
        title={formatTime(createdAt)}
      />
      <div className="mt-0.5 font-play font-bold text-gray-300 tabular-nums">
        {figureText(amount)} {directionUnits[direction][0]}
      </div>
    </a>
  );
}
