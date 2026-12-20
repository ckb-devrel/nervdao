import React, { useId } from "react";
import { createPortal } from "react-dom";
import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { useQuery } from "@tanstack/react-query";
import { Tooltip } from "react-tooltip";
import { useTranslation } from "react-i18next";
import { ickbStateOptions } from "@/cores/ickb";
import { figureText } from "@/cores/ickbFigures";
import IckbInfo from "./IckbInfo";
import { InfoIcon } from "./InfoIcon";
import { tooltipLook } from "./tooltipLook";
import { TooltipIcon } from "./TooltipIcon";

export function IckbStats({ state, className }: { state: ickb.State; className: string }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const tvl = new Intl.NumberFormat(i18n.language, {
    notation: "compact",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(ccc.fixedPointToString(state.poolCkb)));
  const stat = (key: string, label: string, value: string, tooltip: string) => (
    <span className="flex items-baseline gap-2 whitespace-nowrap">
      <span className="flex items-center gap-1 font-work-sans text-sm font-normal text-gray-400">
        {label}
        <TooltipIcon id={id + key} label={tooltip} />
      </span>
      <span className="font-play font-bold text-xl text-white tabular-nums">{value}</span>
      {/* In the body: inside the title it would take the heading's font. */}
      {createPortal(
        <Tooltip
          id={id + key}
          place="bottom-start"
          {...tooltipLook}
          style={{ ...tooltipLook.style, maxWidth: "min(20rem, calc(100vw - 16px))" }}
        >
          {tooltip}
        </Tooltip>,
        document.body,
      )}
    </span>
  );
  return (
    <span className={`items-baseline gap-x-4 gap-y-1 flex-wrap ${className}`}>
      {stat("tvl", t("ickbTvl.label"), `${tvl} CKB`, t("ickbTvl.tooltip", { amount: figureText(state.poolCkb) }))}
      {stat("apy", t("dashboardProfile.apy"), `~${state.apyPercent.toFixed(2)}%`, t("ickbApy.tooltip"))}
    </span>
  );
}

export function IckbTitle() {
  const { t } = useTranslation();
  // Watched without fetching: the iCKB page owns its reads.
  const { data: state } = useQuery({ ...ickbStateOptions(ccc.useSigner()), enabled: false });
  return (
    <span className="flex items-center gap-x-4">
      <span className="flex items-center gap-1">
        iCKB
        <InfoIcon
          place="bottom-start"
          label={t("ickbInfo.whatIsIckb")}
          info={IckbInfo({
            whatIsIckb: t("ickbInfo.whatIsIckb"),
            desc: t("ickbInfo.desc"),
            fasterWithdrawals: t("ickbInfo.fasterWithdrawals"),
            fasterWithdrawalsDesc: t("ickbInfo.fasterWithdrawalsDesc"),
            greaterLiquidity: t("ickbInfo.greaterLiquidity"),
            greaterLiquidityDesc: t("ickbInfo.greaterLiquidityDesc"),
            learnMore: t("ickbInfo.learnMore"),
          })}
        />
      </span>
      {state && <IckbStats state={state} className="hidden lg:flex border-l border-white/20 pl-4" />}
    </span>
  );
}
