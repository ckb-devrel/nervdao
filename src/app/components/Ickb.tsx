'use client'
import React from "react";
import IckbForm from "./IckbForm";
import { IckbFormSkeleton } from "./IckbSkeleton";
import { useTranslation } from "react-i18next";
import { ccc } from "@ckb-ccc/connector-react";
import { identityKey, useIckbState } from "@/cores/ickb";
import { IckbStats } from "./IckbTitle";

const Ickb: React.FC = () => {
  const signer = ccc.useSigner();
  const { data: state, isError } = useIckbState(true);
  const { t } = useTranslation();
  return (
    <>
      {state ? <IckbStats state={state} className="flex flex-col sm:flex-row lg:hidden -mt-1 mb-4" /> : !isError && (
        <div className="flex flex-col sm:flex-row lg:hidden -mt-1 mb-4 gap-x-4 gap-y-1 animate-pulse">
          <div className="my-1 h-5 w-40 rounded bg-gray-800" />
          <div className="my-1 h-5 w-24 rounded bg-gray-800" />
        </div>
      )}
      <div className="flex flex-col flex-grow lg:flex-row lg:items-stretch gap-6 2xl:grid 2xl:grid-cols-3 2xl:items-start">
        {/* Keyed by signer: its preview, history and typed amount belong to one account. */}
        {state ? <IckbForm key={identityKey(signer)} state={state} /> : isError ? (
          <div className="h-full w-full flex items-center justify-center">
            <p className="text-gray-400">{t("ickbForm.stateError")}</p>
          </div>
        ) : <IckbFormSkeleton />}
      </div>
    </>
  )
}

export default Ickb;
