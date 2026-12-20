import { asyncBufferFromUrl, parquetReadObjects } from "hyparquet";

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export type Dataset = {
  id: string;
  file: string;
  title: string;
  description: string;
};

export const DATASETS: Dataset[] = [
  {
    id: "treadmill_stages",
    file: "treadmill_stages.parquet",
    title: "Treadmill stages",
    description:
      "One row per athlete and stage. Flat-equivalent speed is calculated here from the dial speed, the belt factor, and a 2% grade factor.",
  },
  {
    id: "treadmill_sessions",
    file: "treadmill_sessions.parquet",
    title: "Treadmill sessions",
    description: "One row per athlete. Test dates are not filled in yet.",
  },
  {
    id: "treadmill_calibration",
    file: "treadmill_calibration.parquet",
    title: "Treadmill calibration",
    description:
      "Belt factors by site. IFK was measured. CHP is empty and treated as 1.0.",
  },
  {
    id: "forest_reps",
    file: "forest_reps.parquet",
    title: "Forest reps",
    description:
      "One row per athlete and rep. Loop speed is 685 m divided by the adjusted time.",
  },
  {
    id: "forest_sessions",
    file: "forest_sessions.parquet",
    title: "Forest sessions",
    description: "One row per athlete: date, protocol, and whether heart rate was recorded.",
  },
  {
    id: "speed_at_4mmol",
    file: "speed_at_4mmol.parquet",
    title: "Speed at 4 mmol/L",
    description:
      "One row per athlete. Speed at 4 mmol/L after dropping flagged samples, with a leave-one-out range.",
  },
  {
    id: "speed_at_4mmol_date_adjusted",
    file: "speed_at_4mmol_date_adjusted.parquet",
    title: "Speed at 4 mmol/L, date-adjusted",
    description:
      "Forest speed at 4 mmol/L scaled to 1 October 2026. Treadmill speed is unchanged.",
  },
  {
    id: "survey",
    file: "survey.parquet",
    title: "Survey",
    description:
      "One row per athlete. Range answers are stored as the original text and as a midpoint. P09 filled in the survey and has no test sessions.",
  },
];

const BELT: Record<string, number> = { IFK: 0.943, CHP: 1 };

/** Minetti (2002) energy cost, J/kg/m, at gradient i. */
function minetti(i: number) {
  return (
    155.4 * i ** 5 -
    30.4 * i ** 4 -
    43.3 * i ** 3 +
    46.3 * i ** 2 +
    19.5 * i +
    3.6
  );
}

const GRADE_FACTOR = minetti(0.02) / minetti(0);

export const DERIVED = new Set(["speed_kmh_flat", "speed_kmh"]);

function cell(value: unknown): Cell {
  if (value == null) return null;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean" || typeof value === "string") return value;
  return String(value);
}

function rowsFrom(raw: Record<string, unknown>[]): Row[] {
  return raw.map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key, cell(value)])),
  );
}

export function withDerived(id: string, rows: Row[]): Row[] {
  if (id === "treadmill_stages") {
    return rows.map((row) => {
      const site = typeof row.site === "string" ? BELT[row.site] : undefined;
      const set = row.speed_kmh_set;
      const speed =
        site != null && typeof set === "number" ? set * site * GRADE_FACTOR : null;
      return { ...row, speed_kmh_flat: speed };
    });
  }
  if (id === "forest_reps") {
    return rows.map((row) => {
      const time = row.adj_time_s;
      const speed = typeof time === "number" && time > 0 ? (685 / time) * 3.6 : null;
      return { ...row, speed_kmh: speed };
    });
  }
  return rows;
}

export async function loadDataset(dataset: Dataset): Promise<Row[]> {
  const file = await asyncBufferFromUrl({
    url: `/playground-data/${dataset.file}`,
  });
  const raw = await parquetReadObjects({ file });
  return withDerived(dataset.id, rowsFrom(raw));
}

export function columns(rows: Row[]): string[] {
  const keys: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

export function columnKind(rows: Row[], column: string): "number" | "text" {
  let numbers = 0;
  let text = 0;
  for (const row of rows) {
    const value = row[column];
    if (value == null || typeof value === "boolean") continue;
    if (typeof value === "number") numbers += 1;
    else text += 1;
  }
  return text > 0 || numbers === 0 ? "text" : "number";
}

export function athletes(tables: Record<string, Row[]>): string[] {
  const ids = new Set<string>();
  for (const rows of Object.values(tables)) {
    for (const row of rows) {
      if (typeof row.athlete_id === "string") ids.add(row.athlete_id);
    }
  }
  return [...ids].sort();
}

export function surveyRow(tables: Record<string, Row[]>, id: string): Row | undefined {
  return tables.survey?.find((row) => row.athlete_id === id);
}

export function toCsv(rows: Row[]): string {
  const keys = columns(rows);
  const escape = (value: Cell) => {
    if (value == null) return "";
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [
    keys.join(","),
    ...rows.map((row) => keys.map((key) => escape(row[key] ?? null)).join(",")),
  ].join("\n");
}

export function download(filename: string, contents: Blob) {
  const url = URL.createObjectURL(contents);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function formatCell(value: Cell | undefined): string {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") {
    return value.toLocaleString("en-GB", { maximumFractionDigits: 3 });
  }
  return value.replaceAll("_", " ");
}

const LABELS: Record<string, string> = {
  athlete_id: "Athlete",
  age_years: "Age",
  sex: "Sex",
  bmi: "BMI",
  sports_gymnasium: "Sports gymnasium",
  start_age_years: "Started orienteering",
  preferred_discipline: "Preferred discipline",
  self_rating_running: "Running rating",
  self_rating_navigation: "Navigation rating",
  terrain_strength: "Terrain strength",
  training_hours_per_week: "Training hours / week",
  training_hours_per_week_raw: "Training hours / week (answer)",
  orienteering_hours_per_week: "Orienteering hours / week",
  orienteering_hours_per_week_raw: "Orienteering hours / week (answer)",
  alt_training_hours_per_week: "Other training hours / week",
  alt_training_hours_per_week_raw: "Other training hours / week (answer)",
  sessions_per_week: "Sessions / week",
  sessions_per_week_raw: "Sessions / week (answer)",
  orienteering_sessions_per_week: "Orienteering sessions / week",
  strength_sessions_per_week: "Strength sessions / week",
  interval_sessions_per_week: "Interval sessions / week",
  km_per_week: "km / week",
  elevation_m_per_week: "Elevation m / week",
  altitude_last_2y: "Altitude in last 2 years",
  hr_monitor_use: "HR monitor use",
  hr_monitor_type: "HR monitor type",
};

export function label(column: string): string {
  return LABELS[column] ?? column.replaceAll("_", " ");
}
