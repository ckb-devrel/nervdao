import { ccc } from "@ckb-ccc/connector-react";
import { groupDigits } from "@/utils/stringUtils";

// One format for every language, so a figure and the amount field group alike.

// Intl formats a numeric string as written, not through a double that cannot hold eight decimals
// of a large amount.
function exactDecimal(shannons: bigint): `${number}` {
  return ccc.fixedPointToString(shannons) as `${number}`;
}

const balanceFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  roundingMode: "trunc",
});

/** Rounded toward zero, so a figure the user types back never exceeds what is held. */
export function figureText(shannons: bigint): string {
  return balanceFormat.format(exactDecimal(shannons));
}

const estimateFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** An estimate, so rounded half up. */
export function twoDecimals(shannons: bigint): string {
  return estimateFormat.format(exactDecimal(shannons));
}

export function exactText(shannons: bigint): string {
  return groupDigits(ccc.fixedPointToString(shannons));
}

export function caretAfter(shown: string, count: number): number {
  let seen = 0;
  for (let index = 0; index < shown.length; index += 1) {
    if (seen === count) {
      return index;
    }
    if (shown[index] !== ",") {
      seen += 1;
    }
  }
  return shown.length;
}
