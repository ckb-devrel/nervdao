import { ccc } from "@ckb-ccc/connector-react";
import { groupDigits } from "@/utils/stringUtils";

// One format for every language, so a figure and the amount field group alike.

const balanceFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  roundingMode: "trunc",
});

/** Rounded toward zero, so a figure the user types back never exceeds what is held. */
export function figureText(shannons: bigint): string {
  // As a string: a double can't hold eight decimals of a large amount.
  return balanceFormat.format(ccc.fixedPointToString(shannons) as `${number}`);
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
