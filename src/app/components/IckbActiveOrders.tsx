import React from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { IckbOngoingCard } from "./IckbConversionCards";
import { failureLabel, useConversionPreview, useConvert } from "@/hooks/IckbTransaction";
import IckbOrderInfo from "./IckbOrderInfo";
import { useTranslation } from "react-i18next";
import { exactText, figureText } from "@/cores/ickbFigures";
import { IckbStep } from "./IckbStep";
import { IckbUnit } from "./IckbUnit";
import { ButtonLoadingContent } from "./ButtonLoadingContent";

const IckbActiveOrders: React.FC<{
    state: ickb.State;
    preview: ReturnType<typeof useConversionPreview>;
}> = ({ state, preview: { shown, locked, lockedLabel } }) => {
    const { t } = useTranslation();
    const convert = useConvert();
    const built = shown?.built;
    const collect = () => built?.ok && convert(built);
    const noFigure = shown ? "-" : "...";
    const buttonText = locked ? (
        <ButtonLoadingContent>{t(lockedLabel)}</ButtonLoadingContent>
    ) : (
        failureLabel(t, shown, "ckb-to-ickb") ?? t("ickbActiveOrders.collect")
    );
    const title = t("ickbOrderInfo.title");
    const info = IckbOrderInfo({
        title,
        desc: t("ickbOrderInfo.desc"),
        states: (["none", "some", "all"] as const).map((state) => ({
            state,
            label: t("ickbOrderInfo.stateLabel", { state: t(`ickbOrderItem.${state}`) }),
            desc: t(`ickbOrderInfo.${state}`),
        })),
        tip: t("ickbOrderInfo.tip"),
        tipDesc: t("ickbOrderInfo.tipDesc"),
    });

    return (
        <div className="bg-gray-900 rounded-lg p-4 flex flex-col">
            <IckbStep n={2} info={{ label: title, content: info }} dot={state.hasCollectable} className="mb-4" />
            {state.positions.length > 0 ?
                <div className="grid gap-2">
                    {state.positions.map((position) => (
                        <IckbOngoingCard key={`${position.txHash}/${position.direction}`} position={position} />
                    ))}
                </div>
                : <div className="flex items-center justify-center bg-gray-800 rounded-lg p-4">
                    <p className="text-gray-400">{t("ickbActiveOrders.noActiveOrders")}</p>
                </div>
            }
            <p className="pt-4 pb-3 text-center">
                <span className="block text-gray-400">{t("ickbOrderItem.all")}</span>
                <span className="inline-grid grid-cols-[auto_auto] items-baseline gap-x-3 text-3xl max-[389px]:text-2xl font-bold font-play tabular-nums">
                    {([["CKB", state.ckbCollectable], ["iCKB", state.ickbCollectable]] as const).map(([unit, amount]) => {
                        const dim = amount === ccc.Zero ? "text-gray-500" : "";
                        return (
                            <React.Fragment key={unit}>
                                <span className={`text-right ${dim}`}>{figureText(amount)}</span>
                                <IckbUnit unit={unit} className={`justify-self-start ${dim}`} />
                            </React.Fragment>
                        );
                    })}
                </span>
            </p>
            <button
                className="flex h-12 w-full items-center justify-center rounded-lg bg-btn-gradient font-bold text-body-2 text-gray-800 transition duration-200 hover:bg-btn-gradient-hover disabled:opacity-50 disabled:hover:bg-btn-gradient"
                onClick={collect}
                disabled={locked || !built?.ok}
            >
                {buttonText}
            </button>
            <div className="mt-4 space-y-2 sm:px-2">
                <div className="flex justify-between">
                    <span>{t("ickbTxInfo.networkFee")}</span>
                    <span className="whitespace-nowrap tabular-nums">
                        {built?.ok ? `${exactText(built.networkFee)} CKB` : noFigure}
                    </span>
                </div>
            </div>
        </div>
    )
}
export default IckbActiveOrders;
