"use client";

import { useEffect, useMemo, useState } from "react";
import { Scatter, SeriesChart, type Point } from "./Charts";
import {
  DATASETS,
  DERIVED,
  athletes,
  columnKind,
  columns,
  download,
  formatCell,
  label,
  loadDataset,
  surveyRow,
  toCsv,
  type Row,
} from "./data";
import { counts, line, pairs, pearson, spearman, summarise } from "./stats";

type Tool = "table" | "summary" | "relate" | "athlete" | "threshold";

const TOOLS: { id: Tool; name: string }[] = [
  { id: "table", name: "Table" },
  { id: "summary", name: "Summarise" },
  { id: "relate", name: "Relate" },
  { id: "athlete", name: "Athlete" },
  { id: "threshold", name: "4 mmol/L" },
];

export function Playground() {
  const [tables, setTables] = useState<Record<string, Row[]> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(DATASETS[0].id);
  const [tool, setTool] = useState<Tool>("table");

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      DATASETS.map(async (dataset) => [dataset.id, await loadDataset(dataset)] as const),
    )
      .then((entries) => {
        if (!cancelled) setTables(Object.fromEntries(entries));
      })
      .catch(() => {
        if (!cancelled) {
          setError(
            "These tables are not on this server. A local copy belongs in www/public/playground-data/.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <p className="note">{error}</p>;
  if (!tables) return <p className="playground-status">Reading the tables…</p>;

  const dataset = DATASETS.find((item) => item.id === active) ?? DATASETS[0];
  const rows = tables[dataset.id] ?? [];
  const usesTable = tool === "table" || tool === "summary" || tool === "relate";

  return (
    <div className="playground-app">
      {usesTable ? (
        <div className="finding-switch" role="tablist" aria-label="Table">
          {DATASETS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === dataset.id}
              onClick={() => setActive(item.id)}
            >
              {item.title}
            </button>
          ))}
        </div>
      ) : null}
      {usesTable ? <p className="playground-note">{dataset.description}</p> : null}
      {usesTable ? (
        <p className="playground-actions">
          <a href={`/playground-data/${dataset.file}`} download>
            Download parquet
          </a>
          <button
            type="button"
            onClick={() =>
              download(
                `${dataset.id}.csv`,
                new Blob([toCsv(rows)], { type: "text/csv" }),
              )
            }
          >
            Download CSV
          </button>
        </p>
      ) : (
        <details className="data-details">
          <summary>Download the tables</summary>
          <p className="playground-actions">
            {DATASETS.map((item) => (
              <a key={item.id} href={`/playground-data/${item.file}`} download>
                {item.title}
              </a>
            ))}
          </p>
        </details>
      )}

      <div className="finding-switch" role="tablist" aria-label="Tool">
        {TOOLS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tool === item.id}
            onClick={() => setTool(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>

      {tool === "table" ? <DataTable key={dataset.id} rows={rows} /> : null}
      {tool === "summary" ? <Summary key={dataset.id} rows={rows} /> : null}
      {tool === "relate" ? <Relate key={dataset.id} rows={rows} /> : null}
      {tool === "athlete" ? <Athlete tables={tables} /> : null}
      {tool === "threshold" ? <Threshold tables={tables} /> : null}
    </div>
  );
}

function DataTable({ rows }: { rows: Row[] }) {
  const cols = columns(rows);
  const [query, setQuery] = useState("");
  const [athlete, setAthlete] = useState("all");
  const [sort, setSort] = useState<{ column: string; dir: 1 | -1 } | null>(null);
  const ids = useMemo(() => {
    const values = new Set<string>();
    for (const row of rows) {
      if (typeof row.athlete_id === "string") values.add(row.athlete_id);
    }
    return [...values].sort();
  }, [rows]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let next = rows.filter((row) => {
      if (athlete !== "all" && row.athlete_id !== athlete) return false;
      if (!needle) return true;
      return Object.values(row).some((value) =>
        String(value ?? "").toLowerCase().includes(needle),
      );
    });
    if (sort) {
      next = [...next].sort((a, b) => compare(a[sort.column], b[sort.column]) * sort.dir);
    }
    return next;
  }, [rows, query, athlete, sort]);

  return (
    <div>
      <div className="playground-controls">
        <input
          type="search"
          value={query}
          placeholder="Search rows"
          aria-label="Search rows"
          onChange={(event) => setQuery(event.target.value)}
        />
        {ids.length > 0 ? (
          <select
            aria-label="Athlete"
            value={athlete}
            onChange={(event) => setAthlete(event.target.value)}
          >
            <option value="all">All athletes</option>
            {ids.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        ) : null}
        <span className="playground-count">
          {shown.length} of {rows.length} rows
        </span>
      </div>
      <div className="table-wrap playground-table">
        <table className="data">
          <thead>
            <tr>
              {cols.map((column) => (
                <th key={column} className={columnKind(rows, column) === "number" ? "num" : undefined}>
                  <button
                    type="button"
                    onClick={() =>
                      setSort((current) =>
                        current?.column === column
                          ? { column, dir: current.dir === 1 ? -1 : 1 }
                          : { column, dir: 1 },
                      )
                    }
                  >
                    {label(column)}
                    {DERIVED.has(column) ? "*" : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, index) => (
              <tr key={index}>
                {cols.map((column) => (
                  <td
                    key={column}
                    className={columnKind(rows, column) === "number" ? "num" : undefined}
                  >
                    {formatCell(row[column])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cols.some((column) => DERIVED.has(column)) ? (
        <p className="table-note">Columns marked * are calculated in the browser and are not in the parquet file.</p>
      ) : null}
    </div>
  );
}

function Summary({ rows }: { rows: Row[] }) {
  const cols = columns(rows);
  const numericColumns = cols.filter((item) => columnKind(rows, item) === "number");
  const preferred = [
    "lactate_mmol",
    "speed_kmh",
    "speed_kmh_flat",
    "forest_v4_kmh",
    "tm_v4_kmh",
    "km_per_week",
    "training_hours_per_week",
    "age_years",
  ];
  const [column, setColumn] = useState(
    preferred.find((item) => numericColumns.includes(item)) ?? numericColumns[0] ?? cols[0],
  );
  const kind = columnKind(rows, column);
  const numeric = kind === "number" ? summarise(rows, column) : null;
  const listed = kind === "text" ? counts(rows, column) : null;

  return (
    <div>
      <div className="playground-controls">
        <select aria-label="Column" value={column} onChange={(event) => setColumn(event.target.value)}>
          {cols.map((item) => (
            <option key={item} value={item}>
              {label(item)}
            </option>
          ))}
        </select>
      </div>
      {numeric ? (
        <dl className="facts playground-facts">
          {(
            [
              ["n", numeric.n],
              ["Missing", numeric.missing],
              ["Mean", numeric.mean],
              ["SD", numeric.sd],
              ["Min", numeric.min],
              ["Q1", numeric.q1],
              ["Median", numeric.median],
              ["Q3", numeric.q3],
              ["Max", numeric.max],
            ] as const
          ).map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{typeof value === "number" ? formatCell(value) : value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Value</th>
                <th className="num">n</th>
              </tr>
            </thead>
            <tbody>
              {listed?.map((item) => (
                <tr key={item.value}>
                  <td>{item.value}</td>
                  <td className="num">{item.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Relate({ rows }: { rows: Row[] }) {
  const numeric = columns(rows).filter((column) => columnKind(rows, column) === "number");
  const preferredX = ["training_hours_per_week", "speed_kmh_flat", "tm_v4_kmh", "speed_kmh"];
  const preferredY = ["km_per_week", "lactate_mmol", "forest_v4_kmh"];
  const [x, setX] = useState(preferredX.find((item) => numeric.includes(item)) ?? numeric[0] ?? "");
  const [y, setY] = useState(
    preferredY.find((item) => numeric.includes(item) && item !== x) ??
      numeric.find((item) => item !== x) ??
      numeric[0] ??
      "",
  );
  const points = x && y ? pairs(rows, x, y) : [];
  const fit = points.length > 2 ? line(points.map((point) => point.x), points.map((point) => point.y)) : null;

  return (
    <div>
      <div className="playground-controls">
        <select aria-label="X column" value={x} onChange={(event) => setX(event.target.value)}>
          {numeric.map((column) => (
            <option key={column} value={column}>
              {label(column)}
            </option>
          ))}
        </select>
        <select aria-label="Y column" value={y} onChange={(event) => setY(event.target.value)}>
          {numeric.map((column) => (
            <option key={column} value={column}>
              {label(column)}
            </option>
          ))}
        </select>
      </div>
      {points.length > 2 && fit ? (
        <>
          <p>
            n = {points.length}. Pearson r = {formatCell(pearson(points.map((p) => p.x), points.map((p) => p.y)))}.
            Spearman rho = {formatCell(spearman(points.map((p) => p.x), points.map((p) => p.y)))}.{" "}
            {label(y)} = {formatCell(fit.slope)} × {label(x)} {fit.intercept >= 0 ? "+" : "−"}{" "}
            {formatCell(Math.abs(fit.intercept))}.
          </p>
          <Scatter title={`${label(y)} against ${label(x)}`} points={points} xLabel={label(x)} yLabel={label(y)} fit />
        </>
      ) : (
        <p>Choose two numeric columns with at least three complete pairs.</p>
      )}
    </div>
  );
}

function Athlete({ tables }: { tables: Record<string, Row[]> }) {
  const ids = athletes(tables);
  const [id, setId] = useState(ids[0] ?? "");
  const stages = (tables.treadmill_stages ?? []).filter((row) => row.athlete_id === id);
  const reps = (tables.forest_reps ?? []).filter((row) => row.athlete_id === id);
  const treadmill = tables.treadmill_sessions?.find((row) => row.athlete_id === id);
  const forest = tables.forest_sessions?.find((row) => row.athlete_id === id);
  const survey = surveyRow(tables, id);

  const lactate: { name: string; points: Point[] }[] = [
    { name: "Treadmill", points: series(stages, "speed_kmh_flat", "lactate_mmol", "stage") },
    { name: "Forest", points: series(reps, "speed_kmh", "lactate_mmol", "rep") },
  ];
  const heart: { name: string; points: Point[] }[] = [
    { name: "Treadmill", points: series(stages, "speed_kmh_flat", "hr_bpm", "stage") },
    { name: "Forest", points: series(reps, "speed_kmh", "hr_bpm", "rep") },
  ];

  return (
    <div>
      <div className="playground-controls">
        <select aria-label="Athlete" value={id} onChange={(event) => setId(event.target.value)}>
          {ids.map((athlete) => (
            <option key={athlete}>{athlete}</option>
          ))}
        </select>
      </div>
      <p className="playground-note">
        {treadmill?.site ? `Treadmill at ${treadmill.site}. ` : "No treadmill session. "}
        {typeof forest?.session_date === "string" ? `Forest on ${forest.session_date}. ` : "No forest session. "}
        {typeof forest?.protocol_variant === "string" ? `Protocol ${forest.protocol_variant}.` : ""}
      </p>
      {survey ? (
        <dl className="facts playground-facts">
          {(
            [
              ["Age", survey.age_years],
              ["Sex", survey.sex],
              ["BMI", survey.bmi],
              ["Training h / week", survey.training_hours_per_week],
              ["km / week", survey.km_per_week],
              ["Terrain", survey.terrain_strength],
              ["Discipline", survey.preferred_discipline],
              ["Started", survey.start_age_years],
            ] as const
          ).map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{formatCell(typeof value === "string" ? value.replaceAll("_", " ") : value)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="chart-pair">
        <SeriesChart title="Lactate" xLabel="km/h" yLabel="mmol/L" series={lactate} />
        <SeriesChart title="Heart rate" xLabel="km/h" yLabel="bpm" series={heart} />
      </div>
    </div>
  );
}

function Threshold({ tables }: { tables: Record<string, Row[]> }) {
  const [adjusted, setAdjusted] = useState(false);
  const [hideFlags, setHideFlags] = useState(false);
  const [hideLow, setHideLow] = useState(false);
  const [site, setSite] = useState("all");
  const [sex, setSex] = useState("all");
  const source = adjusted ? "speed_at_4mmol_date_adjusted" : "speed_at_4mmol";
  const rows = (tables[source] ?? []).filter((row) => {
    if (hideFlags && row.forest_condition_flag) return false;
    if (hideLow && (row.tm_low_confidence || row.forest_low_confidence)) return false;
    if (site !== "all" && row.tm_site !== site) return false;
    if (sex !== "all") {
      const survey = typeof row.athlete_id === "string" ? surveyRow(tables, row.athlete_id) : undefined;
      if (survey?.sex !== sex) return false;
    }
    return true;
  });
  const points: Point[] = rows.flatMap((row) => {
    if (typeof row.tm_v4_kmh !== "number" || typeof row.forest_v4_kmh !== "number") return [];
    return [
      {
        x: row.tm_v4_kmh,
        y: row.forest_v4_kmh,
        label: typeof row.athlete_id === "string" ? row.athlete_id : "",
        group: typeof row.tm_site === "string" ? row.tm_site : undefined,
      },
    ];
  });
  const fit = points.length > 2 ? line(points.map((point) => point.x), points.map((point) => point.y)) : null;
  const ratios = rows
    .map((row) => row.ratio_forest_tm)
    .filter((value): value is number => typeof value === "number");

  return (
    <div>
      <div className="playground-controls">
        <label>
          <input type="checkbox" checked={adjusted} onChange={(event) => setAdjusted(event.target.checked)} />
          Date-adjusted forest speed
        </label>
        <label>
          <input type="checkbox" checked={hideFlags} onChange={(event) => setHideFlags(event.target.checked)} />
          Hide flagged forest conditions
        </label>
        <label>
          <input type="checkbox" checked={hideLow} onChange={(event) => setHideLow(event.target.checked)} />
          Hide low-confidence estimates
        </label>
        <select aria-label="Site" value={site} onChange={(event) => setSite(event.target.value)}>
          <option value="all">Both sites</option>
          <option value="IFK">IFK</option>
          <option value="CHP">CHP</option>
        </select>
        <select aria-label="Sex" value={sex} onChange={(event) => setSex(event.target.value)}>
          <option value="all">All sexes</option>
          <option value="female">Female</option>
          <option value="male">Male</option>
        </select>
      </div>
      {points.length > 2 && fit ? (
        <>
          <p>
            n = {points.length}. Pearson r = {formatCell(pearson(points.map((p) => p.x), points.map((p) => p.y)))}.
            Spearman rho = {formatCell(spearman(points.map((p) => p.x), points.map((p) => p.y)))}. Forest ={" "}
            {formatCell(fit.slope)} × treadmill {fit.intercept >= 0 ? "+" : "−"} {formatCell(Math.abs(fit.intercept))}.
            Mean ratio {formatCell(ratios.reduce((sum, value) => sum + value, 0) / ratios.length)}.
          </p>
          <Scatter
            title="Forest speed at 4 mmol/L against treadmill speed"
            points={points}
            xLabel="Treadmill km/h"
            yLabel="Forest km/h"
            fit
          />
        </>
      ) : (
        <p>Not enough complete pairs for a line.</p>
      )}
    </div>
  );
}

function series(rows: Row[], x: string, y: string, step: string): Point[] {
  return rows.flatMap((row) => {
    if (typeof row[x] !== "number" || typeof row[y] !== "number") return [];
    return [{ x: row[x], y: row[y], label: `${step} ${formatCell(row[step])}` }];
  });
}

function compare(a: Row[string] | undefined, b: Row[string] | undefined): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}
