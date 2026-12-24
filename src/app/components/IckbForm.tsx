import React from "react";
import { ccc } from "@ckb-ccc/connector-react";
import IckbConvert from "./IckbConvert";
import IckbActiveOrders from "./IckbActiveOrders";
import IckbHistoryOrders from "./IckbHistoryOrders";
import { useTranslation } from "react-i18next";
import { IckbStep } from "./IckbStep";
import { useConversionPreview } from "@/hooks/IckbTransaction";
import type { IckbState } from "@/cores/ickb";

const IckbForm: React.FC<{ state: IckbState }> = ({ state }) => {
    const { t } = useTranslation();
    // A conversion of zero collects what is ready. Completed reads Collect's build state, so both
    // move together.
    const collect = useConversionPreview(state, "ckb-to-ickb", ccc.Zero);
    const collectState = collect.shown?.state ?? state;
    const info = {
        title: t("ickbRequestInfo.title"),
        desc: t("ickbRequestInfo.desc"),
        states: (["order", "direct-plus-order"] as const).map((way) => ({
            state: "way" as const,
            label: t("ickbOrderInfo.stateLabel", { state: t(`ickbTxInfo.via-${way}`) }),
            desc: t(`ickbTxInfo.${way}`),
        })),
        tip: t("ickbRequestInfo.tipDesc"),
    };
    return (
        <>
            <div className="contents lg:flex lg:flex-col lg:flex-1">
                <div className="bg-gray-800 rounded-lg p-4 sm:p-6">
                    <IckbStep n={1} info={info} className="mb-4 lg:-mt-2" />
                    <IckbConvert state={state} />
                </div>
            </div>
            <div className="contents lg:flex lg:flex-col lg:flex-1 lg:space-y-6 2xl:contents">
                <IckbActiveOrders state={collectState} preview={collect} />
                <IckbHistoryOrders state={collectState} />
            </div>
        </>
    );
};

export default IckbForm;
