import React, { useEffect, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { Wallet } from "lucide-react";
import { Tooltip } from "react-tooltip";
import { amountsTooltipLook } from "./tooltipLook";
import { TooltipIcon } from "./TooltipIcon";
import { useTranslation } from "react-i18next";
import { groupDigits, sanitizeNumericInput } from "@/utils/stringUtils";
import { caretAfter, exactText, figureText, twoDecimals } from "@/cores/ickbFigures";
import { directionUnits, formatTime, readyIn } from "@/cores/ickb";
import { failureLabel, useConversionPreview, useConvert } from "@/hooks/IckbTransaction";
import { ButtonLoadingContent } from "./ButtonLoadingContent";
import { IckbRateChart } from "./IckbRateChart";
import { IckbDirection, IckbUnit } from "./IckbUnit";

// The preview completes a real transaction, so it waits for typing to settle.
const PREVIEW_SETTLE_MS = 300;

const directions = ["ckb-to-ickb", "ickb-to-ckb"] as const;

// 11 whole digits pass CKB's whole supply (tens of billions); a pasted run of more would push the
// headline out of its card.
const keptText = (raw: string) => sanitizeNumericInput(raw).replace(/^(\d{11})\d+/, "$1");

// Cut to the two decimals shown, so Available is exactly the sum of its tooltip's two parts.
const floorCents = (shannons: bigint) => shannons - (shannons % BigInt(1_000_000));

const IckbConvert: React.FC<{ state: ickb.State }> = ({ state: live }) => {
  const [direction, setDirection] = useState<ickb.ConversionDirection>("ckb-to-ickb");
  const { t, i18n } = useTranslation();
  const convert = useConvert();
  const [text, setText] = useState("");
  const [settledText, setSettledText] = useState("");
  useEffect(() => {
    const handler = setTimeout(() => setSettledText(text), PREVIEW_SETTLE_MS);
    return () => clearTimeout(handler);
  }, [text]);
  const amount = ccc.fixedPointFrom(text);
  const settled = ccc.fixedPointFrom(settledText);
  const preview = useConversionPreview(live, direction, settled);
  const { locked, lockedLabel } = preview;
  // Only a build for the typed amount may be signed.
  const isCurrent = amount > ccc.Zero && settled === amount;
  const shown = isCurrent ? preview.shown : undefined;
  // The build's state, so every figure describes what Request signs.
  const state = shown?.state ?? live;
  const built = shown?.built;
  const conversion = built?.ok && built.conversionKind !== "collect-only" ? built : undefined;
  const noFigure = amount === ccc.Zero || shown ? "-" : "...";

  const isCkb = direction === "ckb-to-ickb";
  const [inUnit, outUnit] = directionUnits[direction];
  const [native, collectable] = isCkb
    ? [state.ckbNative, state.ckbCollectable]
    : [state.ickbNative, state.ickbCollectable];
  // The newest state: a new amount gets a new build anyway.
  const convertible = isCkb ? live.ckbConvertible : live.ickbConvertible;
  // At the SDK's default order fee.
  const quote = ickb.quoteConversion(state.exchangeRatio, direction, amount);

  // A comma appearing or vanishing mid-string throws the caret to the end, so once React has set
  // the grouped value it goes back after as many kept characters as it followed. A microtask runs
  // before paint.
  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { target } = e;
    const { value, selectionStart } = target;
    const count = keptText(value.slice(0, selectionStart ?? value.length)).length;
    setText(keptText(value));
    queueMicrotask(() => {
      const position = caretAfter(target.value, count);
      target.setSelectionRange(position, position);
    });
  };

  // Cleared only once it went through, so a failed send can be retried; the settled amount too,
  // so the fresh read doesn't rebuild the sent amount.
  const handleSubmit = async () => {
    if (conversion && (await convert(conversion))) {
      setText("");
      setSettledText("");
    }
  };

  const buttonText = (() => {
    if (locked) {
      return (
        <ButtonLoadingContent>{t(lockedLabel)}</ButtonLoadingContent>
      );
    }
    // The amount, not the text, so "0" or "0." say it too.
    if (amount === ccc.Zero) {
      return t("ickbRequest.enterAmount");
    }
    return failureLabel(t, shown, direction) ?? t("ickbRequest.request");
  })();

  return (
    <>
      <div role="tablist" className="flex gap-1 p-1 mb-4 font-play bg-gray-900 border border-white/10 rounded-lg">
        {directions.map((tab) => {
          const isSelected = tab === direction;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={isSelected}
              disabled={locked}
              className={`basis-1/2 h-12 flex items-center justify-center text-sm max-[359px]:text-xs sm:text-base rounded-md transition duration-200 ${isSelected
                ? "bg-btn-gradient text-gray-800 font-bold shadow-[0_0_8px_0_rgba(71,255,246,0.4)]"
                : "text-gray-400 enabled:hover:text-white enabled:hover:bg-white/10 disabled:opacity-50"}`}
              onClick={() => setDirection(tab)}
            >
              <IckbDirection direction={tab} />
            </button>
          );
        })}
      </div>
      <div className="mb-2 flex items-center justify-end gap-1.5">
        <Wallet aria-hidden size={18} className="text-gray-400" />
        <span className="sr-only">
          {t("ickbForm.inWallet")} + {t("ickbOrderItem.all")}
        </span>
        <span className="whitespace-nowrap tabular-nums">
          {figureText(floorCents(native) + floorCents(collectable))} <IckbUnit unit={inUnit} />
        </span>
        <TooltipIcon id="available-tooltip" label={t("ickbForm.availableInfo")} />
        <Tooltip id="available-tooltip" place="bottom-end" {...amountsTooltipLook}>
          <div className="grid max-w-xs grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm sm:text-base tabular-nums text-white">
            <span>{t("ickbForm.inWallet")}</span>
            <span className="text-right whitespace-nowrap">{figureText(native)} {inUnit}</span>
            {/* CKB only: the SDK's ckbNative counts the capacity of the wallet's iCKB cells. */}
            {isCkb && <span className="col-span-2 -mt-1 text-gray-400">{t("ickbForm.inWalletCkbInfo")}</span>}
            <span>{t("ickbOrderItem.all")}</span>
            <span className="text-right whitespace-nowrap">{figureText(collectable)} {inUnit}</span>
            <span className="col-span-2 mt-1">{t("ickbForm.availableInfo")}</span>
          </div>
        </Tooltip>
      </div>
      {/* The row takes the border and tints globals.css gives every input; the input's border-0
          needs the important mark against those unlayered rules. */}
      <div className="flex items-center rounded border border-transparent bg-white/5 focus-within:border-[color:var(--border-focus)] hover:border-[color:var(--border-hover)] hover:not-focus-within:bg-white/10">
        <input
          className="min-w-0 flex-1 border-0! bg-transparent p-3 pr-0 text-left text-base placeholder:text-gray-300"
          type="text"
          inputMode="decimal"
          value={groupDigits(text)}
          onChange={handleAmountChange}
          readOnly={locked}
          placeholder="0"
        />
        {/* A shade lighter than NervDAO's, which fell under AA on the field's tints. */}
        <span className="flex shrink-0 items-baseline gap-2 p-3 sm:gap-3">
          <IckbUnit unit={inUnit} className="text-sm sm:text-base text-gray-300" />
          {convertible > ccc.Zero && (
            <span
              className={locked ? "text-gray-300" : "text-teal-400 cursor-pointer"}
              onClick={() => !locked && setText(ccc.fixedPointToString(convertible))}
            >
              {t("common.max")}
            </span>
          )}
        </span>
      </div>
      <p className="pt-4 pb-3 text-center">
        <span className="block text-gray-400">{t("ickbRequest.receive")}</span>
        <span className={`block text-3xl max-[389px]:text-2xl font-bold font-play tabular-nums ${amount === ccc.Zero ? "text-gray-500" : ""}`}>
          ≈{twoDecimals(quote.ok ? quote.convertedAmount : ccc.Zero)} <IckbUnit unit={outUnit} />
        </span>
      </p>
      <button
        onClick={handleSubmit}
        className="flex h-12 w-full items-center justify-center px-4 text-center leading-tight rounded-lg bg-btn-gradient font-bold text-body-2 text-gray-800 transition duration-200 hover:bg-btn-gradient-hover disabled:opacity-50 disabled:hover:bg-btn-gradient"
        // Converting zero would only collect, which Collect owns.
        disabled={locked || !conversion}
      >
        {buttonText}
      </button>
      <div className="mt-6">
        <IckbRateChart
          direction={direction}
          amount={amount}
        />
      </div>
      <div className="mt-3 border-t border-white/20 pt-3 space-y-2">
        <div className="flex justify-between">
          <span>{t("ickbTxInfo.ready")}</span>
          {conversion ? (
            <span title={formatTime(conversion.readyAt)}>{readyIn(conversion.readyAt, i18n.language) ?? t("ickbOrderItem.anyMoment")}</span>
          ) : (
            <span>{noFigure}</span>
          )}
        </div>
        <div className="flex justify-between">
          <span>{t("ickbTxInfo.via")}</span>
          {conversion ? (
            <span>{t(`ickbTxInfo.via-${conversion.conversionKind}`)}</span>
          ) : (
            <span>{noFigure}</span>
          )}
        </div>
        {/* Exact: two decimals would hide the network fee. */}
        <div className="flex justify-between">
          <span className="flex items-center gap-1">
            {t("ickbTxInfo.fee")}
            <TooltipIcon id="fee-tooltip" label={t("ickbTxInfo.fee")} />
          </span>
          <Tooltip id="fee-tooltip" place="bottom-start" {...amountsTooltipLook}>
            <div className="grid grid-cols-[auto_auto] sm:grid-cols-[auto_auto_auto] gap-x-2 sm:gap-x-4 gap-y-1 text-sm sm:text-base tabular-nums whitespace-nowrap">
              {([
                ["networkFee", conversion?.networkFee],
                ["conversionFee", conversion?.conversionFee],
                ["cellSpace", conversion?.cellSpace],
              ] as const).map(([label, value], i) => (
                <React.Fragment key={label}>
                  {i > 0 && <span className="hidden sm:block" />}
                  <span>{t(`ickbTxInfo.${label}`)}</span>
                  <span className="text-right">
                    {value === undefined ? noFigure : `${exactText(value)} CKB`}
                  </span>
                </React.Fragment>
              ))}
              {conversion && (
                <span className="col-start-2 sm:col-start-auto -mt-1 sm:mt-0 text-right sm:text-left text-gray-400 whitespace-normal sm:whitespace-nowrap">
                  {t("ickbTxInfo.cellSpaceNote")}
                </span>
              )}
            </div>
          </Tooltip>
          <span className="whitespace-nowrap tabular-nums">
            {conversion ? `${exactText(conversion.conversionFee + conversion.networkFee)} CKB` : noFigure}
          </span>
        </div>
      </div>
    </>
  );
};

export default IckbConvert;
