"use client";

import { useMemo } from "react";
import { Scatter, type Point } from "./Charts";
import {
  athleteMeasures,
  columnKind,
  columns,
  DATASETS,
  formatCell,
  formatMaybePace,
  label,
  type Row,
} from "./data";
import { counts, line, mean, pairs, pearson, rSquared, spearman, withResiduals } from "./stats";

const ATHLETE_SOURCE = "athlete_measures";

export function Ask({
  tables,
  source,
  x,
  y,
  onChange,
  onSelect,
}: {
  tables: Record<string, Row[]>;
  source: string;
  x: string;
  y: string;
  onChange: (next: { x: string; y: string; source: string }) => void;
  onSelect: (id: string) => void;
}) {
  const rows = useMemo(() => {
    if (source === ATHLETE_SOURCE) return withResiduals(athleteMeasures(tables));
    return tables[source] ?? [];
  }, [tables, source]);
  const cols = columns(rows);
  const xKind = x ? columnKind(rows, x) : "text";
  const yKind = y ? columnKind(rows, y) : "text";
  const numericY = yKind === "number";

  return (
    <div>
      <p className="playground-note">
        Athlete measures joins the survey to speed at 4 mmol/L. Other tables stay as collected.
        Click a point to open that athlete.
      </p>
      <div className="playground-controls">
        <select
          aria-label="Source"
          value={source}
          onChange={(event) => {
            const next = event.target.value;
            const nextRows =
              next === ATHLETE_SOURCE ? withResiduals(athleteMeasures(tables)) : (tables[next] ?? []);
            const nextCols = columns(nextRows);
            onChange({
              source: next,
              x: nextCols.includes(x) ? x : (nextCols[1] ?? nextCols[0] ?? ""),
              y: nextCols.includes(y) ? y : (nextCols[2] ?? nextCols[0] ?? ""),
            });
          }}
        >
          <option value={ATHLETE_SOURCE}>Athlete measures</option>
          {DATASETS.map((dataset) => (
            <option key={dataset.id} value={dataset.id}>
              {dataset.title}
            </option>
          ))}
        </select>
        <select
          aria-label="X column"
          value={x}
          onChange={(event) => onChange({ source, x: event.target.value, y })}
        >
          {cols.map((column) => (
            <option key={column} value={column}>
              {label(column)}
            </option>
          ))}
        </select>
        <select
          aria-label="Y column"
          value={y}
          onChange={(event) => onChange({ source, x, y: event.target.value })}
        >
          {cols.map((column) => (
            <option key={column} value={column}>
              {label(column)}
            </option>
          ))}
        </select>
      </div>
      {x && y && xKind === "number" && numericY ? (
        <NumericAsk rows={rows} x={x} y={y} onSelect={onSelect} />
      ) : null}
      {x && y && xKind === "text" && numericY ? <GroupAsk rows={rows} x={x} y={y} /> : null}
      {x && y && !numericY ? <p>Choose a numeric measure for the vertical axis.</p> : null}
    </div>
  );
}

function NumericAsk({
  rows,
  x,
  y,
  onSelect,
}: {
  rows: Row[];
  x: string;
  y: string;
  onSelect: (id: string) => void;
}) {
  const points: Point[] = pairs(rows, x, y);
  const fit = points.length > 2 ? line(points.map((point) => point.x), points.map((point) => point.y)) : null;
  if (points.length <= 2 || !fit) {
    return <p>Choose two numeric columns with at least three complete pairs.</p>;
  }
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return (
    <>
      <p>
        n = {points.length}. Pearson r = {formatCell(pearson(xs, ys))}. R² = {formatCell(rSquared(xs, ys))}.
        Spearman rho = {formatCell(spearman(xs, ys))}. {label(y)} = {formatCell(fit.slope)} × {label(x)}{" "}
        {fit.intercept >= 0 ? "+" : "−"} {formatCell(Math.abs(fit.intercept))}.
      </p>
      <Scatter
        title={`${label(y)} against ${label(x)}`}
        points={points}
        xLabel={label(x)}
        yLabel={label(y)}
        fit
        onSelect={onSelect}
      />
    </>
  );
}

function GroupAsk({ rows, x, y }: { rows: Row[]; x: string; y: string }) {
  const groups = counts(rows, x).map((item) => {
    const subset = rows.filter((row) => {
      const value = row[x];
      const key = value == null ? "—" : typeof value === "boolean" ? (value ? "yes" : "no") : String(value);
      return key === item.value;
    });
    const values = subset
      .map((row) => row[y])
      .filter((value): value is number => typeof value === "number");
    return {
      value: item.value,
      n: values.length,
      mean: values.length > 0 ? mean(values) : null,
    };
  });

  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th>{label(x)}</th>
            <th className="num">n</th>
            <th className="num">Mean {label(y)}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <tr key={group.value}>
              <td>{group.value === "—" ? group.value : formatCell(group.value)}</td>
              <td className="num">{group.n}</td>
              <td className="num">{formatMaybePace(y, group.mean)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
