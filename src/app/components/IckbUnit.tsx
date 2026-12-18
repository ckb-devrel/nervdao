import { ickb } from "@ickb/sdk";
import { Trans } from "react-i18next";
import { Box, createLucideIcon, type LucideIcon } from "lucide-react";
import type { Unit } from "@/cores/ickb";

const DropletShine = createLucideIcon("droplet-shine", [
  ["path", { d: "M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z", key: "drop" }],
  ["path", { d: "M8.5 15a3.5 3.5 0 0 0 3.5 3.5", key: "shine" }],
]);

const unitIcons: Record<Unit, LucideIcon> = { CKB: Box, iCKB: DropletShine };

export function IckbUnit({
  unit,
  className = "",
  stacked = false,
}: {
  unit: Unit;
  className?: string;
  stacked?: boolean;
}) {
  const Icon = unitIcons[unit];
  return (
    <span className={`inline-flex items-baseline gap-[0.25em] whitespace-nowrap ${className}`}>
      <Icon aria-hidden className="h-[1.15em] w-[1.15em] shrink-0 self-center" />
      {stacked ? (
        // A hidden "iCKB" in the same cell sizes it in any font.
        <span className="inline-grid">
          <span aria-hidden className="invisible col-start-1 row-start-1">iCKB</span>
          <span className="col-start-1 row-start-1">{unit}</span>
        </span>
      ) : (
        unit
      )}
    </span>
  );
}

export function IckbDirection({ direction, stacked = false }: { direction: ickb.ConversionDirection; stacked?: boolean }) {
  return (
    <span className="whitespace-nowrap">
      <Trans
        i18nKey={`ickbDirection.${direction}`}
        components={{ ckb: <IckbUnit unit="CKB" stacked={stacked} />, ickb: <IckbUnit unit="iCKB" stacked={stacked} /> }}
      />
    </span>
  );
}
