"use client";

import { useMemo, useState } from "react";
import { Scatter, type Point } from "./Charts";
import { formatCell, formatPace, type Row } from "./data";
import { DEFAULT_FILTERS, filteredMeasures, type SpeedFilters } from "./filters";
import { line, mean, pearson, rSquared, spearman } from "./stats";

export function Transfer({
  tables,
  selected,
  onSelect,
}: {
  tables: Record<string, Row[]>;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [filters, setFilters] = useState<SpeedFilters>(DEFAULT_FILTERS);
  const rows = useMemo(() => filteredMeasures(tables, filters), [tables, filters]);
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
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const fit = points.length > 2 ? line(xs, ys) : null;
  const ratios = rows
    .map((row) => row.ratio_forest_tm)
    .filter((value): value is number => typeof value === "number");
  const forestPaces = rows
    .map((row) => row.forest_v4_kmh)
    .filter((value): value is number => typeof value === "number");
  const tmPaces = rows
    .map((row) => row.tm_v4_kmh)
    .filter((value): value is number => typeof value === "number");

  return (
    <div>
      <p className="playground-note">
        Speed at 4 mmol/L on the treadmill and in the forest. Click a point to open that athlete.
      </p>
      <FilterBar filters={filters} onChange={setFilters} />
      {points.length > 2 && fit ? (
        <>
          <dl className="facts playground-facts">
            <Fact name="Athletes" value={String(points.length)} />
            <Fact name="Pearson r" value={formatCell(pearson(xs, ys))} />
            <Fact name="R²" value={formatCell(rSquared(xs, ys))} />
            <Fact name="Mean ratio" value={formatCell(mean(ratios))} />
            <Fact name="Treadmill pace" value={formatPace(mean(tmPaces))} />
            <Fact name="Forest pace" value={formatPace(mean(forestPaces))} />
          </dl>
          <p>
            Forest = {formatCell(fit.slope)} × treadmill {fit.intercept >= 0 ? "+" : "−"}{" "}
            {formatCell(Math.abs(fit.intercept))}. Spearman rho = {formatCell(spearman(xs, ys))}.
          </p>
          <Scatter
            title="Forest speed at 4 mmol/L against treadmill speed"
            points={points}
            xLabel="Treadmill km/h"
            yLabel="Forest km/h"
            fit
            selected={selected}
            onSelect={onSelect}
          />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Athlete</th>
                  <th className="num">Treadmill</th>
                  <th className="num">Forest</th>
                  <th className="num">Ratio</th>
                  <th className="num">Leftover</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const id = typeof row.athlete_id === "string" ? row.athlete_id : "";
                  return (
                    <tr key={id}>
                      <td>
                        <button type="button" className="text-button" onClick={() => onSelect(id)}>
                          {id}
                        </button>
                      </td>
                      <td className="num">
                        {formatCell(row.tm_v4_kmh)} km/h · {formatPace(row.tm_v4_kmh)}
                      </td>
                      <td className="num">
                        {formatCell(row.forest_v4_kmh)} km/h · {formatPace(row.forest_v4_kmh)}
                      </td>
                      <td className="num">{formatCell(row.ratio_forest_tm)}</td>
                      <td className="num">{formatSigned(row.residual_forest_kmh)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p>Not enough complete pairs for a line.</p>
      )}
    </div>
  );
}

export function FilterBar({
  filters,
  onChange,
}: {
  filters: SpeedFilters;
  onChange: (filters: SpeedFilters) => void;
}) {
  return (
    <div className="playground-controls">
      <label>
        <input
          type="checkbox"
          checked={filters.adjusted}
          onChange={(event) => onChange({ ...filters, adjusted: event.target.checked })}
        />
        Date-adjusted forest speed
      </label>
      <label>
        <input
          type="checkbox"
          checked={filters.hideFlags}
          onChange={(event) => onChange({ ...filters, hideFlags: event.target.checked })}
        />
        Hide flagged forest conditions
      </label>
      <label>
        <input
          type="checkbox"
          checked={filters.hideLow}
          onChange={(event) => onChange({ ...filters, hideLow: event.target.checked })}
        />
        Hide low-confidence estimates
      </label>
      <select
        aria-label="Site"
        value={filters.site}
        onChange={(event) => onChange({ ...filters, site: event.target.value })}
      >
        <option value="all">Both sites</option>
        <option value="IFK">IFK</option>
        <option value="CHP">CHP</option>
      </select>
      <select
        aria-label="Sex"
        value={filters.sex}
        onChange={(event) => onChange({ ...filters, sex: event.target.value })}
      >
        <option value="all">All sexes</option>
        <option value="female">Female</option>
        <option value="male">Male</option>
      </select>
    </div>
  );
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function formatSigned(value: Row[string] | undefined): string {
  if (typeof value !== "number") return "—";
  const text = formatCell(value);
  return value > 0 ? `+${text}` : text;
}
