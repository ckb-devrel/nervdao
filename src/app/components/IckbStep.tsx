import React from "react";
import { useTranslation } from "react-i18next";
import { CollectableDot } from "./IckbCollectableDot";
import IckbOrderInfo from "./IckbOrderInfo";
import { InfoIcon } from "./InfoIcon";

export function IckbStep({
  n,
  info,
  dot,
  className,
}: {
  n: 1 | 2 | 3;
  info?: React.ComponentProps<typeof IckbOrderInfo>;
  dot?: boolean;
  className: string;
}) {
  const { t } = useTranslation();
  return (
    <h3 className={`flex items-center gap-2 font-play text-xl font-bold ${className}`}>
      <span aria-hidden className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-900 text-sm text-cyan-400">
        {n}
        {dot && <CollectableDot className="-top-0.5 -right-0.5 ring-gray-900" />}
      </span>
      <span className="sr-only">{t("ickbStep.step", { n })}:</span>
      {t(`ickbStep.${(["request", "collect", "completed"] as const)[n - 1]}`)}
      {/* Request's heading sits beside the sidebar, so its tooltip opens rightward. */}
      {info && <InfoIcon info={<IckbOrderInfo {...info} />} label={info.title} place={n === 1 ? "bottom-start" : "bottom"} />}
    </h3>
  );
}
