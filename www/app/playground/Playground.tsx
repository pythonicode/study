"use client";

import { useEffect, useMemo, useState } from "react";
import { Ask } from "./Ask";
import { AthleteView } from "./AthleteView";
import { Scatter } from "./Charts";
import {
  DATASETS,
  DERIVED,
  athletes,
  columnKind,
  columns,
  download,
  formatCell,
  formatMaybePace,
  label,
  loadDataset,
  toCsv,
  type Row,
} from "./data";
import { Leftover } from "./Leftover";
import { counts, line, pairs, pearson, spearman, summarise } from "./stats";
import { Transfer } from "./Transfer";

type Tool = "transfer" | "athlete" | "leftover" | "ask" | "tables";
type TableTool = "table" | "summary" | "relate";

const TOOLS: { id: Tool; name: string }[] = [
  { id: "transfer", name: "Transfer" },
  { id: "athlete", name: "Athlete" },
  { id: "leftover", name: "Leftover" },
  { id: "ask", name: "Ask" },
  { id: "tables", name: "Tables" },
];

const PROMPTS: {
  question: string;
  tool: Tool;
  ask?: { x: string; y: string };
}[] = [
  { question: "Does treadmill threshold predict forest threshold?", tool: "transfer" },
  { question: "Who holds more forest speed than the treadmill predicts?", tool: "leftover" },
  { question: "What do one athlete’s two tests look like?", tool: "athlete" },
  {
    question: "Does rough-ground strength show up in the leftover?",
    tool: "ask",
    ask: { x: "terrain_strength", y: "residual_forest_kmh" },
  },
  {
    question: "Does weekly climbing relate to forest threshold?",
    tool: "ask",
    ask: { x: "elevation_m_per_week", y: "forest_v4_kmh" },
  },
  {
    question: "Does RPE track lactate on the treadmill?",
    tool: "ask",
    ask: { x: "lactate_mmol", y: "rpe_borg" },
  },
];

export function Playground() {
  const [tables, setTables] = useState<Record<string, Row[]> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("transfer");
  const [athleteId, setAthleteId] = useState("P01");
  const [ask, setAsk] = useState({ source: "athlete_measures", x: "tm_v4_kmh", y: "forest_v4_kmh" });

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      DATASETS.map(async (dataset) => [dataset.id, await loadDataset(dataset)] as const),
    )
      .then((entries) => {
        if (!cancelled) {
          const next = Object.fromEntries(entries);
          setTables(next);
          const ids = athletes(next);
          setAthleteId((current) => (ids.includes(current) ? current : (ids[0] ?? "")));
        }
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

  const openAthlete = (id: string) => {
    setAthleteId(id);
    setTool("athlete");
  };

  return (
    <div className="playground-app">
      <ul className="playground-prompts">
        {PROMPTS.map((prompt) => (
          <li key={prompt.question}>
            <button
              type="button"
              onClick={() => {
                setTool(prompt.tool);
                if (prompt.ask) {
                  setAsk({
                    source: prompt.ask.x === "lactate_mmol" ? "treadmill_stages" : "athlete_measures",
                    ...prompt.ask,
                  });
                }
              }}
            >
              {prompt.question}
            </button>
          </li>
        ))}
      </ul>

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

      {tool === "transfer" ? (
        <Transfer tables={tables} selected={athleteId} onSelect={openAthlete} />
      ) : null}
      {tool === "athlete" ? (
        <AthleteView tables={tables} id={athleteId} onIdChange={setAthleteId} />
      ) : null}
      {tool === "leftover" ? (
        <Leftover tables={tables} selected={athleteId} onSelect={openAthlete} />
      ) : null}
      {tool === "ask" ? (
        <Ask
          key={`${ask.source}-${ask.x}-${ask.y}`}
          tables={tables}
          source={ask.source}
          x={ask.x}
          y={ask.y}
          onChange={setAsk}
          onSelect={openAthlete}
        />
      ) : null}
      {tool === "tables" ? <Tables tables={tables} /> : null}
    </div>
  );
}

function Tables({ tables }: { tables: Record<string, Row[]> }) {
  const [active, setActive] = useState(DATASETS[0].id);
  const [tool, setTool] = useState<TableTool>("table");
  const dataset = DATASETS.find((item) => item.id === active) ?? DATASETS[0];
  const rows = tables[dataset.id] ?? [];

  return (
    <div>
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
      <p className="playground-note">{dataset.description}</p>
      <p className="playground-actions">
        <a href={`/playground-data/${dataset.file}`} download>
          Download parquet
        </a>
        <button
          type="button"
          onClick={() =>
            download(`${dataset.id}.csv`, new Blob([toCsv(rows)], { type: "text/csv" }))
          }
        >
          Download CSV
        </button>
      </p>
      <div className="finding-switch" role="tablist" aria-label="Table tool">
        {(
          [
            ["table", "Table"],
            ["summary", "Summarise"],
            ["relate", "Relate"],
          ] as const
        ).map(([id, name]) => (
          <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)}>
            {name}
          </button>
        ))}
      </div>
      {tool === "table" ? <DataTable key={dataset.id} rows={rows} /> : null}
      {tool === "summary" ? <Summary key={dataset.id} rows={rows} /> : null}
      {tool === "relate" ? <Relate key={dataset.id} rows={rows} /> : null}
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
                    {formatMaybePace(column, row[column])}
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
              <dd>
                {typeof value === "number"
                  ? formatMaybePace(column, value)
                  : value}
              </dd>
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
                  <td>{item.value === "—" ? item.value : formatCell(item.value)}</td>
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

function compare(a: Row[string] | undefined, b: Row[string] | undefined): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}
