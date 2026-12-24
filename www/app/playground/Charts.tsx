import { formatCell } from "./data";
import { line } from "./stats";

export type Point = { x: number; y: number; label?: string; group?: string };

const WIDTH = 640;
const HEIGHT = 360;

export function Scatter({
  title,
  points,
  xLabel,
  yLabel,
  fit = false,
  selected,
  onSelect,
}: {
  title: string;
  points: Point[];
  xLabel: string;
  yLabel: string;
  fit?: boolean;
  selected?: string;
  onSelect?: (label: string) => void;
}) {
  const pad = { top: 28, right: 16, bottom: 42, left: 52 };
  const innerW = WIDTH - pad.left - pad.right;
  const innerH = HEIGHT - pad.top - pad.bottom;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const xPad = (x1 - x0 || 1) * 0.08;
  const yPad = (y1 - y0 || 1) * 0.12;
  const sx = (value: number) =>
    pad.left + ((value - (x0 - xPad)) / (x1 - x0 + 2 * xPad)) * innerW;
  const sy = (value: number) =>
    pad.top + (1 - (value - (y0 - yPad)) / (y1 - y0 + 2 * yPad)) * innerH;

  const fitted = fit && points.length > 1 ? line(xs, ys) : null;
  const groups = [...new Set(points.map((point) => point.group).filter(Boolean))];

  return (
    <figure className="chart-figure">
      <p className="chart-title">{title}</p>
      <svg className="chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img">
        <line className="chart-axis" x1={pad.left} y1={pad.top} x2={pad.left} y2={HEIGHT - pad.bottom} />
        <line className="chart-axis" x1={pad.left} y1={HEIGHT - pad.bottom} x2={WIDTH - pad.right} y2={HEIGHT - pad.bottom} />
        <text className="chart-axis-label" x={pad.left} y={16}>
          {yLabel}
        </text>
        <text className="chart-axis-label" x={WIDTH - pad.right} y={HEIGHT - 8} textAnchor="end">
          {xLabel}
        </text>
        {fitted ? (
          <line
            className="chart-reference"
            x1={sx(x0 - xPad)}
            y1={sy(fitted.intercept + fitted.slope * (x0 - xPad))}
            x2={sx(x1 + xPad)}
            y2={sy(fitted.intercept + fitted.slope * (x1 + xPad))}
          />
        ) : null}
        {points.map((point, index) => {
          const active = Boolean(point.label && point.label === selected);
          return (
            <circle
              key={`${point.label ?? ""}-${index}`}
              className={
                active ? "chart-marker" : point.group === "CHP" ? "chart-marker" : "chart-point"
              }
              cx={sx(point.x)}
              cy={sy(point.y)}
              r={active ? 6 : point.group === "CHP" ? 4.5 : 4}
              style={onSelect && point.label ? { cursor: "pointer" } : undefined}
              onClick={
                onSelect && point.label
                  ? () => onSelect(point.label ?? "")
                  : undefined
              }
            >
              {point.label ? <title>{point.label}</title> : null}
            </circle>
          );
        })}
      </svg>
      {groups.length > 1 ? (
        <ul className="chart-legend">
          <li>
            <span className="swatch swatch-ink" /> IFK
          </li>
          <li>
            <span className="swatch swatch-accent" /> CHP
          </li>
        </ul>
      ) : null}
    </figure>
  );
}

export function SeriesChart({
  title,
  xLabel,
  yLabel,
  series,
}: {
  title: string;
  xLabel: string;
  yLabel: string;
  series: { name: string; points: Point[] }[];
}) {
  const points = series.flatMap((item) => item.points);
  if (points.length === 0) return <p>No points for this chart.</p>;
  const pad = { top: 16, right: 12, bottom: 36, left: 44 };
  const innerW = WIDTH - pad.left - pad.right;
  const innerH = HEIGHT - pad.top - pad.bottom;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(0, ...ys);
  const y1 = Math.max(...ys);
  const xPad = (x1 - x0 || 1) * 0.06;
  const yPad = (y1 - y0 || 1) * 0.1;
  const sx = (value: number) =>
    pad.left + ((value - (x0 - xPad)) / (x1 - x0 + 2 * xPad)) * innerW;
  const sy = (value: number) =>
    pad.top + (1 - (value - y0) / (y1 - y0 + yPad)) * innerH;

  return (
    <figure className="chart-figure">
      <p className="chart-title">{title}</p>
      <svg className="chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img">
        <line className="chart-axis" x1={pad.left} y1={sy(y0)} x2={pad.left} y2={sy(y1)} />
        <line className="chart-axis" x1={pad.left} y1={HEIGHT - pad.bottom} x2={WIDTH - pad.right} y2={HEIGHT - pad.bottom} />
        <text className="chart-axis-label" x={WIDTH - pad.right} y={HEIGHT - 6} textAnchor="end">
          {xLabel}
        </text>
        <text className="chart-axis-label" x={pad.left} y={12}>
          {yLabel}
        </text>
        {series.map((item) => {
          const ordered = [...item.points].sort((a, b) => a.x - b.x);
          const path = ordered
            .map((point, index) => `${index === 0 ? "M" : "L"} ${sx(point.x)} ${sy(point.y)}`)
            .join(" ");
          const marked = item.name === "Forest";
          return (
            <g key={item.name}>
              <path
                className={marked ? "chart-reference" : "chart-line"}
                d={path}
                fill="none"
              />
              {ordered.map((point, index) => (
                <circle
                  key={index}
                  className={marked ? "chart-marker" : "chart-point"}
                  cx={sx(point.x)}
                  cy={sy(point.y)}
                  r={3.5}
                >
                  <title>
                    {point.label}: {formatCell(point.y)}
                  </title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <ul className="chart-legend">
        {series.map((item) => (
          <li key={item.name}>
            <span className={`swatch ${item.name === "Forest" ? "swatch-accent" : "swatch-ink"}`} />
            {item.name}
          </li>
        ))}
      </ul>
    </figure>
  );
}
