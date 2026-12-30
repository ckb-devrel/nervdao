"use client";

import React, { useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { identityKey, type Unit } from "@/cores/ickb";
import IckbTransfer from "./IckbTransfer";
import Transfer from "./Transfer";

const units: Unit[] = ["CKB", "iCKB"];

// Switching unmounts a form: its draft or late Max goes with it, while a send in flight goes on and
// reports in its toasts.
const TransferPage: React.FC = () => {
  const [unit, setUnit] = useState<Unit>("CKB");
  // Keys both forms: what they hold belongs to one account.
  const account = identityKey(ccc.useSigner());

  return (
    <>
      <div role="tablist" className="flex gap-1 p-1 mb-4 mx-auto w-full max-w-2xl font-play bg-gray-900 border border-white/10 rounded-lg">
        {units.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={tab === unit}
            className={`basis-1/2 h-12 rounded-md text-sm sm:text-base transition duration-200 ${tab === unit
              ? "bg-btn-gradient text-gray-800 font-bold shadow-[0_0_8px_0_rgba(71,255,246,0.4)]"
              : "text-gray-400 hover:text-white hover:bg-white/10"}`}
            onClick={() => setUnit(tab)}
          >
            {tab}
          </button>
        ))}
      </div>
      {unit === "CKB" ? <Transfer key={account} /> : <IckbTransfer key={account} />}
    </>
  );
};

export default TransferPage;
