import { useId, useMemo } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { ickb } from "@ickb/sdk";
import { Trans, useTranslation } from "react-i18next";
import { directionUnits } from "@/cores/ickb";
import { IckbUnit } from "./IckbUnit";

const W = 400;
const H = 120;

const unitLook = "font-play text-lg font-bold text-white";

export function IckbRateChart({
  direction,
  amount,
}: {
  direction: ickb.ConversionDirection;
  amount: bigint;
}) {
  const { t, i18n } = useTranslation();
  const { client } = ccc.useCcc();
  const gradientId = useId();
  const isCkb = direction === "ckb-to-ickb";
  const [inUnit, outUnit] = directionUnits[direction];
  const chain = client.addressPrefix === "ckb" ? "mainnet" : "testnet";

  // The field's 11-digit cap keeps this far below a cell's u64 of shannons, so the marks stay
  // real figures.
  const scale = Number(ccc.fixedPointToString(ccc.numMax(amount, ccc.One)));

  const view = useMemo(() => {
    const samples = ickb
      .worthCurve(chain)
      .map(({ time, ckbPerIckb }) => ({ x: time.getTime(), y: isCkb ? 1 / ckbPerIckb : ckbPerIckb }));
    const xs = samples.map((s) => s.x);
    const ys = samples.map((s) => s.y);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const px = (x: number) => ((x - minX) / (maxX - minX)) * W;
    const py = (y: number) => H - ((y - minY) / (maxY - minY)) * H;
    const line = samples.map((s) => `${px(s.x)},${py(s.y)}`).join(" ");
    // Four in zh, which groups by 万 and prints 1,000 to 9,999 without a suffix: three would show
    // 2345 as a plain, silently rounded 2350.
    const compact = new Intl.NumberFormat(i18n.language, {
      notation: "compact",
      maximumSignificantDigits: i18n.language === "zh" ? 4 : 3,
      maximumFractionDigits: 2,
      roundingPriority: "lessPrecision",
    });
    const ratios = [maxY, (minY + maxY) / 2, minY];
    const places = Math.max(
      ...ratios.map(
        (r) => compact.formatToParts(r * scale).find(({ type }) => type === "fraction")?.value.length ?? 0,
      ),
    );
    const tick = new Intl.NumberFormat(i18n.language, {
      notation: "compact",
      minimumFractionDigits: places,
      maximumFractionDigits: places,
    });
    const marks = ratios.map((r) => tick.format(r * scale));
    const amountText = compact.format(scale);
    const years = [minX, (minX + maxX) / 2, maxX].map((x) => new Date(x).getUTCFullYear());
    const tip = samples[samples.length - 1];
    return { line, area: `0,${H} ${line} ${W},${H}`, marks, years, tipTop: py(tip.y) / H, amountText };
  }, [chain, isCkb, scale, i18n.language]);

  return (
    <figure>
      <figcaption className="mb-4 flex flex-col gap-x-4 text-gray-300 sm:flex-row sm:items-baseline sm:justify-between">
        <h4 className="whitespace-nowrap">
          <Trans
            i18nKey="ickbChart.title"
            values={{ amount: view.amountText }}
            components={{ amount: <span className={unitLook} />, unit: <IckbUnit unit={inUnit} className={unitLook} /> }}
          />
        </h4>
        <span className="self-end whitespace-nowrap sm:self-auto">
          <Trans i18nKey="ickbChart.inUnit" components={{ unit: <IckbUnit unit={outUnit} className={unitLook} /> }} />
        </span>
      </figcaption>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
        {/* The marks and dot are HTML, so they don't stretch with the plot. */}
        <div className="relative h-28">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            aria-hidden
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#47fff6" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#47fff6" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((f) => (
              <line
                key={f}
                x1="0"
                x2={W}
                y1={f * H}
                y2={f * H}
                vectorEffect="non-scaling-stroke"
                className="stroke-white/10"
              />
            ))}
            <polygon points={view.area} fill={`url(#${gradientId})`} />
            <polyline
              points={view.line}
              fill="none"
              strokeWidth="2"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-cyan-400"
            />
          </svg>
          <span
            aria-hidden
            className="absolute right-0 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400 ring-2 ring-gray-800"
            style={{ top: `${view.tipTop * 100}%` }}
          />
        </div>
        <div className="relative h-28 w-14 sm:w-16 whitespace-nowrap text-sm sm:text-base text-gray-300 tabular-nums">
          {view.marks.map((m, i) => (
            <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 50}%` }}>
              {m}
            </span>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-sm sm:text-base text-gray-300">
          {view.years.map((y, i) => (
            <span key={i}>{y}</span>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-gray-400">
        {t(isCkb ? "ickbChart.captionCkb" : "ickbChart.captionIckb")}
      </p>
    </figure>
  );
}
