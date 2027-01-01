"use client";

import type { QualitySample, StockpileMovement } from "@/lib/stockpile";

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function pickTickIndexes(count: number, maximum = 6): Set<number> {
  if (count <= maximum) {
    return new Set(Array.from({ length: count }, (_, index) => index));
  }
  const step = Math.ceil((count - 1) / (maximum - 1));
  const ticks = new Set<number>();
  for (let index = 0; index < count; index += step) ticks.add(index);
  ticks.add(count - 1);
  return ticks;
}

function uniqueDateTicks(dates: string[], maximum = 6): Set<number> {
  const raw = pickTickIndexes(dates.length, maximum);
  const lastLabel = dates[dates.length - 1];
  const ticks = new Set<number>();
  let previousLabel = "";
  for (const index of Array.from(raw).sort((a, b) => a - b)) {
    const label = dates[index];
    if (index !== dates.length - 1 && label === lastLabel) continue;
    if (label === previousLabel) continue;
    ticks.add(index);
    previousLabel = label;
  }
  return ticks;
}

function niceStep(span: number): number {
  const rough = Math.max(1, span / 4);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const factor =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return factor * magnitude;
}

function formatMT(value: number): string {
  if (Math.abs(value) >= 1000) {
    const compact = value / 1000;
    return `${Number.isInteger(compact) ? compact : compact.toFixed(1)}k`;
  }
  return String(Math.round(value));
}

export function StockpileBalanceChart({
  movements,
}: {
  movements: StockpileMovement[];
}) {
  if (movements.length < 2) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        At least two ledger movements are needed to plot the balance path.
      </p>
    );
  }
  const width = 760;
  const height = 230;
  const pad = { left: 48, right: 16, top: 16, bottom: 32 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const values = movements.map((movement) => movement.balanceAfterMT);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const range = Math.max(200, maxValue - minValue);
  const step = niceStep(range);
  const yMin = Math.max(
    0,
    Math.floor((minValue - range * 0.15) / step) * step
  );
  const yMax =
    Math.ceil((maxValue + range * 0.15) / step) * step || yMin + step;
  const span = Math.max(1, yMax - yMin);
  const y = (value: number) =>
    pad.top + innerH - ((value - yMin) / span) * innerH;
  const x = (index: number) =>
    pad.left + (index / (movements.length - 1)) * innerW;
  const gridValues: number[] = [];
  for (let value = yMin; value <= yMax + step / 2; value += step) {
    gridValues.push(value);
  }
  const ticks = uniqueDateTicks(
    movements.map((movement) => formatShortDate(movement.occurredAt)),
    6
  );

  const linePath = movements
    .map((movement, index) => {
      const prefix = index === 0 ? "M" : "L";
      return `${prefix}${x(index).toFixed(1)},${y(movement.balanceAfterMT).toFixed(1)}`;
    })
    .join(" ");
  const areaPath = `${linePath} L${x(movements.length - 1).toFixed(1)},${(pad.top + innerH).toFixed(1)} L${x(0).toFixed(1)},${(pad.top + innerH).toFixed(1)} Z`;
  const lastIndex = movements.length - 1;
  const lastMovement = movements[lastIndex];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Stockpile ledger balance path in tonnes"
      className="h-auto w-full overflow-visible"
    >
      <defs>
        <linearGradient id="stockpile-balance-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.03" />
        </linearGradient>
      </defs>
      <text x={8} y={12} className="fill-muted-foreground text-[11px] font-medium">
        MT
      </text>
      {gridValues.map((value) => (
        <g key={`grid-${value}`}>
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={y(value)}
            y2={y(value)}
            className="stroke-border"
            strokeDasharray="3 5"
            strokeWidth={1}
          />
          <text
            x={pad.left - 8}
            y={y(value) + 3.5}
            textAnchor="end"
            className="fill-muted-foreground text-[12px]"
          >
            {formatMT(value)}
          </text>
        </g>
      ))}
      <path d={areaPath} fill="url(#stockpile-balance-gradient)" />
      <path
        d={linePath}
        fill="none"
        stroke="#d97706"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {movements.map((movement, index) => {
        const isAdjustment = movement.movementType === "Adjustment";
        return (
          <g key={movement.id}>
            <circle
              cx={x(index)}
              cy={y(movement.balanceAfterMT)}
              r={isAdjustment ? 4.2 : 3}
              className={isAdjustment ? "fill-violet-600" : "fill-amber-600"}
              stroke="var(--card)"
              strokeWidth={1.5}
            >
              <title>
                {`${formatShortDate(movement.occurredAt)} · ${movement.movementType} · ${movement.reference}: ${movement.quantityMT > 0 ? "+" : ""}${movement.quantityMT.toLocaleString("en-US")} MT → balance ${movement.balanceAfterMT.toLocaleString("en-US")} MT`}
              </title>
            </circle>
            {ticks.has(index) ? (
              <text
                x={x(index)}
                y={height - 9}
                textAnchor={
                  index === 0
                    ? "start"
                    : index === lastIndex
                      ? "end"
                      : "middle"
                }
                className="fill-muted-foreground text-[12px]"
              >
                {formatShortDate(movement.occurredAt)}
              </text>
            ) : null}
          </g>
        );
      })}
      <text
        x={x(lastIndex) - 4}
        y={y(lastMovement.balanceAfterMT) - 11}
        textAnchor="end"
        className="fill-foreground text-[12px] font-semibold"
        stroke="var(--card)"
        strokeWidth={4}
        paintOrder="stroke"
      >
        {`${lastMovement.balanceAfterMT.toLocaleString("en-US")} MT`}
      </text>
    </svg>
  );
}

export function QualityTrendChart({
  samples,
  minGar,
}: {
  samples: QualitySample[];
  minGar: number;
}) {
  const sorted = samples
    .slice()
    .sort(
      (a, b) =>
        new Date(a.sampledAt).getTime() - new Date(b.sampledAt).getTime()
    );
  if (sorted.length < 2) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        At least two quality samples are needed to plot the GAR trend.
      </p>
    );
  }
  const width = 760;
  const height = 220;
  const pad = { left: 52, right: 16, top: 18, bottom: 32 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const values = sorted.map((sample) => sample.garKcal);
  const low = Math.min(...values, minGar);
  const high = Math.max(...values, minGar);
  const step = high - low <= 120 ? 50 : niceStep(Math.max(50, high - low));
  const yMin = Math.floor((low - 10) / step) * step;
  const yMax = Math.ceil((high + 10) / step) * step;
  const span = Math.max(step, yMax - yMin);
  const y = (value: number) =>
    pad.top + innerH - ((value - yMin) / span) * innerH;
  const x = (index: number) =>
    pad.left + (index / (sorted.length - 1)) * innerW;
  const gridValues: number[] = [];
  for (let value = yMin; value <= yMax + step / 2; value += step) {
    gridValues.push(value);
  }
  const ticks = uniqueDateTicks(
    sorted.map((sample) => formatShortDate(sample.sampledAt)),
    5
  );
  const thresholdY = y(minGar);
  const linePath = sorted
    .map((sample, index) => {
      const prefix = index === 0 ? "M" : "L";
      return `${prefix}${x(index).toFixed(1)},${y(sample.garKcal).toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Coal quality GAR samples against the export minimum"
      className="h-auto w-full overflow-visible"
    >
      {gridValues.map((value) => (
        <g key={`grid-${value}`}>
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={y(value)}
            y2={y(value)}
            className="stroke-border"
            strokeDasharray="3 5"
            strokeWidth={1}
          />
          <text
            x={pad.left - 8}
            y={y(value) + 3.5}
            textAnchor="end"
            className="fill-muted-foreground text-[12px]"
          >
            {Math.round(value).toLocaleString("en-US")}
          </text>
        </g>
      ))}
      <line
        x1={pad.left}
        x2={width - pad.right}
        y1={thresholdY}
        y2={thresholdY}
        className="stroke-red-500/70"
        strokeDasharray="5 4"
        strokeWidth={1.2}
      />
      <text
        x={width - pad.right}
        y={thresholdY + 15}
        textAnchor="end"
        className="fill-red-600 text-[11px] font-medium dark:fill-red-400"
        stroke="var(--card)"
        strokeWidth={4}
        paintOrder="stroke"
      >
        {`Min ${minGar.toLocaleString("en-US")} GAR`}
      </text>
      <path
        d={linePath}
        fill="none"
        stroke="#d97706"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {sorted.map((sample, index) => {
        const below = sample.garKcal < minGar;
        return (
          <g key={sample.id}>
            <circle
              cx={x(index)}
              cy={y(sample.garKcal)}
              r={below ? 4.2 : 3.2}
              className={below ? "fill-red-500" : "fill-amber-600"}
              stroke="var(--card)"
              strokeWidth={1.5}
            >
              <title>
                {`${formatShortDate(sample.sampledAt)} · ${sample.sampleSource} ${sample.reference}: ${sample.garKcal.toLocaleString("en-US")} GAR${below ? " (below spec)" : ""}`}
              </title>
            </circle>
            {ticks.has(index) ? (
              <text
                x={x(index)}
                y={height - 9}
                textAnchor={
                  index === 0
                    ? "start"
                    : index === sorted.length - 1
                      ? "end"
                      : "middle"
                }
                className="fill-muted-foreground text-[12px]"
              >
                {formatShortDate(sample.sampledAt)}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
