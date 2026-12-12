import { ccc } from "@ckb-ccc/connector-react";
import Link from "next/link";
import { useCallback } from "react";
import { Trans } from "react-i18next";
import { truncateString } from "@/utils/stringUtils";

export function useGetExplorerLink() {
  const { client } = ccc.useCcc();

  const prefix =
    client.addressPrefix === "ckb"
      ? "https://explorer.nervos.org"
      : "https://testnet.explorer.nervos.org";

  // A message whose <tx> tag shows the hash shortened and linked to the explorer: the full 66
  // characters would fill the toast. Stable per explorer, since callbacks list it as a dependency.
  const withTx = useCallback(
    (key: string, hash: string) => (
      <Trans
        i18nKey={key}
        values={{ hash: truncateString(hash, 6, 4) }}
        components={{
          tx: (
            <a
              href={`${prefix}/transaction/${hash}`}
              target="_blank"
              rel="noopener noreferrer"
              // Whole, so the toast never wraps inside the short hash.
              className="underline whitespace-nowrap"
            />
          ),
        }}
      />
    ),
    [prefix],
  );

  return {
    index: prefix,
    withTx,
    explorerAddress: (addr: string, display?: string) => {
      return (
        <Link
          className="underline"
          href={`${prefix}/address/${addr}`}
          target="_blank"
        >
          {display ?? addr}
        </Link>
      );
    },
    explorerTransaction: (txHash: string, display?: string) => {
      return (
        <Link
          className="underline"
          href={`${prefix}/transaction/${txHash}`}
          target="_blank"
        >
          {display ?? txHash}
        </Link>
      );
    },
  };
}