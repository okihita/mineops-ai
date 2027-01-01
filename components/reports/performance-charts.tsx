"use client";

import { FUEL_LIMIT_L_PER_MT, type DailyPerformancePoint } from "@/lib/reporting";

function xTickIndexes(count: number): Set<number> {
  if (count <= 10) {
    return new Set(Array.from({ length: count }, (_, index) => index));
  }
  const step = Math.ceil(count / 7);
  const ticks = new Set<number>();
  for (let index = 0; index < count; index += step) ticks.add(index);
  ticks.add(count - 1);
  return ticks;
}

function formatTickValue(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  return String(value);
}

export function ProductionTrendChart({
  daily,
}: {
  daily: DailyPerformancePoint[];
}) {
  if (daily.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No daily KPI rows in this window.
      </p>
    );
  }
  const width = 760;
  const height = 250;
  const pad = { left: 46, right: 12, top: 14, bottom: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const maxValue = Math.max(
    1,
    ...daily.map((day) => Math.max(day.coalMT, day.targetMT))
  );
  const magnitude = 10 ** Math.floor(Math.log10(maxValue));
  const yMax =
    Math.ceil((maxValue * 1.08) / (magnitude / 2)) * (magnitude / 2);
  const y = (value: number) => pad.top + innerH - (value / yMax) * innerH;
  const groupWidth = innerW / daily.length;
  const tickIndexes = xTickIndexes(daily.length);
  const gridValues = [0, yMax / 4, yMax / 2, (3 * yMax) / 4, yMax];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Daily coal production versus target"
      className="h-auto w-full overflow-visible"
    >
      <defs>
        <linearGradient id="report-production-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      {gridValues.map((value) => (
        <g key={`grid-${value}`}>
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={y(value)}
            y2={y(value)}
            className="stroke-border"
            strokeDasharray={value === 0 ? undefined : "3 5"}
            strokeWidth={1}
          />
          <text
            x={pad.left - 8}
            y={y(value) + 3.5}
            textAnchor="end"
            className="fill-muted-foreground text-[11px]"
          >
            {formatTickValue(Math.round(value))}
          </text>
        </g>
      ))}
      {daily.map((day, index) => {
        const groupX = pad.left + index * groupWidth;
        const barWidth = Math.max(3, Math.min(15, groupWidth * 0.26));
        const gap = Math.max(1.5, barWidth * 0.16);
        const center = groupX + groupWidth / 2;
        const targetX = center - barWidth - gap / 2;
        const actualX = center + gap / 2;
        const targetTop = y(day.targetMT);
        const actualTop = y(day.coalMT);
        return (
          <g key={day.date}>
            <title>
              {`${day.label}: ${day.coalMT.toLocaleString("en-US")} MT vs ${day.targetMT.toLocaleString("en-US")} MT target (${day.attainmentPct}%)`}
            </title>
            <rect
              x={targetX}
              y={targetTop}
              width={barWidth}
              height={Math.max(1, pad.top + innerH - targetTop)}
              rx={2}
              className="fill-muted-foreground/20"
            />
            <rect
              x={actualX}
              y={actualTop}
              width={barWidth}
              height={Math.max(1, pad.top + innerH - actualTop)}
              rx={2}
              fill="url(#report-production-gradient)"
              className={day.attainmentPct >= 100 ? "" : "opacity-80"}
            />
            {tickIndexes.has(index) ? (
              <text
                x={center}
                y={height - 12}
                textAnchor={daily.length > 12 ? "middle" : "middle"}
                className="fill-muted-foreground text-[11px]"
              >
                {day.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export function FuelTrendChart({ daily }: { daily: DailyPerformancePoint[] }) {
  if (daily.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No daily KPI rows in this window.
      </p>
    );
  }
  const width = 760;
  const height = 230;
  const pad = { left: 46, right: 76, top: 16, bottom: 32 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const values = daily.map((day) => day.fuelPerMT);
  const yMin = Math.floor((Math.min(...values, FUEL_LIMIT_L_PER_MT) - 0.02) / 0.1) * 0.1;
  const yMax = Math.ceil((Math.max(...values, FUEL_LIMIT_L_PER_MT) + 0.03) / 0.1) * 0.1;
  const span = Math.max(0.01, yMax - yMin);
  const x = (index: number) =>
    daily.length === 1
      ? pad.left + innerW / 2
      : pad.left + (index / (daily.length - 1)) * innerW;
  const y = (value: number) =>
    pad.top + innerH - ((value - yMin) / span) * innerH;
  const linePath = daily
    .map(
      (day, index) =>
        `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(day.fuelPerMT).toFixed(1)}`
    )
    .join(" ");
  const areaPath = `${linePath} L ${x(daily.length - 1).toFixed(1)} ${pad.top + innerH} L ${x(0).toFixed(1)} ${pad.top + innerH} Z`;
  const tickIndexes = xTickIndexes(daily.length);
  const gridValues: number[] = [];
  for (let value = yMin; value <= yMax + 0.0001; value += 0.1) {
    gridValues.push(Math.round(value * 100) / 100);
  }
  const limitY = y(FUEL_LIMIT_L_PER_MT);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Daily average fuel burn per tonne versus the 0.66 litre limit"
      className="h-auto w-full overflow-visible"
    >
      <defs>
        <linearGradient id="report-fuel-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {gridValues.map((value) => (
        <g key={`grid-${value}`}>
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={y(value)}
            y2={y(value)}
            className="stroke-border"
            strokeDasharray={value === yMin ? undefined : "3 5"}
            strokeWidth={1}
          />
          <text
            x={pad.left - 8}
            y={y(value) + 3.5}
            textAnchor="end"
            className="fill-muted-foreground text-[11px]"
          >
            {value.toFixed(2)}
          </text>
        </g>
      ))}
      <line
        x1={pad.left}
        x2={width - pad.right}
        y1={limitY}
        y2={limitY}
        className="stroke-red-500/70"
        strokeDasharray="6 4"
        strokeWidth={1.2}
      />
      <text
        x={width - pad.right + 6}
        y={limitY + 3.5}
        className="fill-red-600 text-[11px] dark:fill-red-400"
      >
        limit {FUEL_LIMIT_L_PER_MT}
      </text>
      <path d={areaPath} fill="url(#report-fuel-gradient)" />
      <path
        d={linePath}
        fill="none"
        className="stroke-amber-500"
        strokeWidth={2.2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {daily.map((day, index) => {
        const over = day.fuelPerMT > FUEL_LIMIT_L_PER_MT;
        return (
          <g key={day.date}>
            <circle
              cx={x(index)}
              cy={y(day.fuelPerMT)}
              r={over ? 4 : 3}
              className={over ? "fill-red-500" : "fill-amber-500"}
              stroke="var(--background)"
              strokeWidth={1.5}
            >
              <title>
                {`${day.label}: ${day.fuelPerMT} L/MT (${day.fuelLiters.toLocaleString("en-US")} L for ${day.coalMT.toLocaleString("en-US")} MT)`}
              </title>
            </circle>
            {over ? (
              <text
                x={x(index)}
                y={y(day.fuelPerMT) - 9}
                textAnchor={index === daily.length - 1 ? "end" : "middle"}
                className="fill-red-600 text-[11px] font-semibold dark:fill-red-400"
              >
                {day.fuelPerMT.toFixed(2)}
              </text>
            ) : null}
            {tickIndexes.has(index) ? (
              <text
                x={x(index)}
                y={height - 11}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px]"
              >
                {day.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
