import React from "react";
import { ickb } from "@ickb/sdk";
import { ccc } from "@ckb-ccc/connector-react";
import { skipToken, useQuery } from "@tanstack/react-query";
import type { IckbState } from "@/cores/ickb";
import { IckbCompletedCard } from "./IckbConversionCards";
import { IckbCompletedRowsSkeleton } from "./IckbSkeleton";
import { useTranslation } from "react-i18next";
import { ButtonLoadingContent } from "./ButtonLoadingContent";
import { IckbStep } from "./IckbStep";

// As the Dashboard's Recent Transactions.
const PAGE_SIZE = 5;

/**
 * The history lists ongoing conversions too, skipped at render against `state` as the SDK's docs
 * advise: a filter on the fetched page would show one sent in between as completed.
 */
const IckbHistoryOrders: React.FC<{ state: IckbState }> = ({ state }) => {
    const signer = ccc.useSigner();
    const { t } = useTranslation();
    const [limit, setLimit] = React.useState(PAGE_SIZE);
    const ongoing = state.positions.length;
    const { data, isError } = useQuery({
        // Keyed by the state's read, not polled, so it stays at most one read ahead of the state.
        queryKey: ["ickbHistory", state.readAt, limit],
        staleTime: Infinity,
        queryFn: signer
            ? async () => {
                const entries: ickb.HistoryEntry[] = [];
                // One entry past the page and the ongoing ones tells whether there is more.
                for await (const entry of ickb.readHistory(signer)) {
                    entries.push(entry);
                    if (entries.length > limit + ongoing) break;
                }
                return { entries, limit };
            }
            : skipToken,
    });
    // The last good page, shown while another loads and after one fails. Never another wallet's: a
    // new signer remounts the page.
    const [page, setPage] = React.useState(data);
    if (data && data !== page) setPage(data);
    // A larger page that failed gives its size back, so Show more asks again.
    if (isError && page && limit > page.limit) setLimit(page.limit);
    const ongoingHashes = new Set(state.positions.map((position) => position.txHash));
    const completed = (page?.entries ?? []).filter((entry) => !ongoingHashes.has(entry.txHash));
    const entries = completed.slice(0, page?.limit);
    const hasMore = completed.length > entries.length;
    const isGrowing = page !== undefined && limit > page.limit;

    return (
        <div className="bg-gray-900 rounded-lg p-4 flex flex-col">
            <IckbStep
                n={3}
                info={{ title: t("ickbOrderInfo.title"), desc: t("ickbHistoryOrders.info") }}
                className="mb-4"
            />
            {!page && !isError ? <IckbCompletedRowsSkeleton /> : entries.length > 0 ? <>
                <div className="grid gap-2">
                    {entries.map((entry) => <IckbCompletedCard key={entry.txHash} entry={entry} />)}
                </div>
                {hasMore ? (
                    <button
                        className="self-start h-6 mt-4 text-cyan-400 enabled:hover:underline"
                        onClick={() => setLimit(limit + PAGE_SIZE)}
                        disabled={isGrowing}
                        aria-busy={isGrowing}
                    >
                        {isGrowing ? (
                            <ButtonLoadingContent>{t("ickbHistoryOrders.showMore")}</ButtonLoadingContent>
                        ) : (
                            t("ickbHistoryOrders.showMore")
                        )}
                    </button>
                ) : undefined}</>
                : <div className="flex flex-grow items-center justify-center bg-gray-800 rounded-lg p-4">
                    <p className="text-gray-400">{t(page ? "ickbHistoryOrders.none" : "ickbHistoryOrders.error")}</p>
                </div>}
        </div>
    )
}
export default IckbHistoryOrders;
