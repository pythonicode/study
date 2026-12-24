import type { Row } from "./data";

export function numbers(rows: Row[], column: string): number[] {
  const values: number[] = [];
  for (const row of rows) {
    const value = row[column];
    if (typeof value === "number") values.push(value);
  }
  return values;
}

export function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function sd(values: number[]): number {
  if (values.length < 2) return Number.NaN;
  const center = mean(values);
  const sum = values.reduce((total, value) => total + (value - center) ** 2, 0);
  return Math.sqrt(sum / (values.length - 1));
}

export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0];
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  return sorted[low] + (sorted[high] - sorted[low]) * (index - low);
}

export type NumericSummary = {
  n: number;
  missing: number;
  mean: number;
  sd: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
};

export function summarise(rows: Row[], column: string): NumericSummary | null {
  const values = numbers(rows, column).sort((a, b) => a - b);
  if (values.length === 0) return null;
  return {
    n: values.length,
    missing: rows.length - values.length,
    mean: mean(values),
    sd: sd(values),
    min: values[0],
    q1: quantile(values, 0.25),
    median: quantile(values, 0.5),
    q3: quantile(values, 0.75),
    max: values[values.length - 1],
  };
}

export function counts(rows: Row[], column: string): { value: string; n: number }[] {
  const tally = new Map<string, number>();
  for (const row of rows) {
    const value = row[column];
    const key =
      value == null ? "—" : typeof value === "boolean" ? (value ? "yes" : "no") : String(value);
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  return [...tally.entries()]
    .map(([value, n]) => ({ value, n }))
    .sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
}

function ranks(values: number[]): number[] {
  const order = values.map((value, index) => ({ value, index }));
  order.sort((a, b) => a.value - b.value);
  const ranked = new Array<number>(values.length);
  let start = 0;
  while (start < order.length) {
    let end = start;
    while (end + 1 < order.length && order[end + 1].value === order[start].value) {
      end += 1;
    }
    const rank = (start + end) / 2 + 1;
    for (let index = start; index <= end; index += 1) ranked[order[index].index] = rank;
    start = end + 1;
  }
  return ranked;
}

export function rSquared(xs: number[], ys: number[]): number {
  const r = pearson(xs, ys);
  return r * r;
}

export function withResiduals(rows: Row[]): Row[] {
  const pairs = rows.filter(
    (row) => typeof row.tm_v4_kmh === "number" && typeof row.forest_v4_kmh === "number",
  );
  if (pairs.length < 3) return rows;
  const fit = line(
    pairs.map((row) => row.tm_v4_kmh as number),
    pairs.map((row) => row.forest_v4_kmh as number),
  );
  return rows.map((row) => {
    if (typeof row.tm_v4_kmh !== "number" || typeof row.forest_v4_kmh !== "number") {
      return { ...row, predicted_forest_v4_kmh: null, residual_forest_kmh: null };
    }
    const predicted = fit.intercept + fit.slope * row.tm_v4_kmh;
    return {
      ...row,
      predicted_forest_v4_kmh: predicted,
      residual_forest_kmh: row.forest_v4_kmh - predicted,
    };
  });
}

export function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i += 1) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  return num / Math.sqrt(dx * dy);
}

export function spearman(xs: number[], ys: number[]): number {
  return pearson(ranks(xs), ranks(ys));
}

export function line(xs: number[], ys: number[]): { slope: number; intercept: number } {
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i += 1) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const slope = num / den;
  return { slope, intercept: my - slope * mx };
}

export function pairs(
  rows: Row[],
  x: string,
  y: string,
): { x: number; y: number; label: string }[] {
  const points: { x: number; y: number; label: string }[] = [];
  for (const row of rows) {
    if (typeof row[x] !== "number" || typeof row[y] !== "number") continue;
    points.push({
      x: row[x],
      y: row[y],
      label: typeof row.athlete_id === "string" ? row.athlete_id : "",
    });
  }
  return points;
}
