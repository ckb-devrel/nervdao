import {
  CKB,
  
} from "@ickb/lumos-utils";
export function truncateString(str: string, frontChars: number, endChars: number): string {
  if (str.length <= frontChars + endChars) {
    return str;
  }
  return `${str.slice(0, frontChars)}...${str.slice(-endChars)}`;
}

export function truncateAddress(address: string, frontChars = 6, endChars = 4): string {
  return truncateString(address, frontChars, endChars);
}

export function formatBalance(balanceStr: string): string {
  const number = parseFloat(balanceStr);
  if (isNaN(number)) {
    return '0.00';
  }
  return groupDigits(number.toFixed(2));
}

/** Thousands separators for the whole part of a decimal string; sign, decimals and non-numbers stay as is. */
export function groupDigits(text: string): string {
  // Only up to the dot: the same lookahead over the decimals would group them too.
  return text.replace(/^[^.]*/, (whole) => whole.replace(/\B(?=(\d{3})+$)/g, ","));
}
export function toText(n: bigint) {
  return String(n / CKB) + String(Number(n % CKB) / Number(CKB)).slice(1);
}

/**
 * Sanitizes the text of an amount field: digits and the first dot stay, leading zeros go but a zero
 * whole part keeps one, decimals past the 8th, the precision of CKB, are cut and a leading dot
 * gains a zero ("." → "0.", ".5" → "0.5").
 */
export function sanitizeNumericInput(raw: string): string {
  const [whole = "", ...decimals] = raw.replace(/[^0-9.]/g, "").split(".");
  const digits = whole.replace(/^0+(?=\d)/, "");
  if (decimals.length === 0) {
    return digits;
  }
  return `${digits === "" ? "0" : digits}.${decimals.join("").slice(0, 8)}`;
}

export function toBigInt(text: string) {
  const [decimal, ...fractionals] = text.split(".");
  return BigInt(
    (decimal ?? "0") + ((fractionals ?? []).join("") + "00000000").slice(0, 8),
  );
}
