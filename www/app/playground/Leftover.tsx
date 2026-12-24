"use client";

import { useMemo, useState } from "react";
import { formatCell, type Row } from "./data";
import { DEFAULT_FILTERS, filteredMeasures, type SpeedFilters } from "./filters";
import { mean, sd } from "./stats";
import { FilterBar } from "./Transfer";

export function Leftover({
  tables,
  selected,
  onSelect,
}: {
  tables: Record<string, Row[]>;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [filters, setFilters] = useState<SpeedFilters>(DEFAULT_FILTERS);
  const rows = useMemo(
    () =>
      filteredMeasures(tables, filters)
        .filter((row) => typeof row.residual_forest_kmh === "number")
        .sort(
          (a, b) => (b.residual_forest_kmh as number) - (a.residual_forest_kmh as number),
        ),
    [tables, filters],
  );
  const residuals = rows.map((row) => row.residual_forest_kmh as number);
  const max = Math.max(0.4, ...residuals.map((value) => Math.abs(value)));
  const chosen = rows.find((row) => row.athlete_id === selected);

  return (
    <div>
      <p className="playground-note">
        Leftover is forest speed at 4 mmol/L minus the speed predicted from the treadmill line.
        Positive means the athlete held more forest speed than the treadmill test suggests.
      </p>
      <FilterBar filters={filters} onChange={setFilters} />
      {rows.length > 2 ? (
        <>
          <dl className="facts playground-facts">
            <div>
              <dt>Athletes</dt>
              <dd>{rows.length}</dd>
            </div>
            <div>
              <dt>Leftover SD</dt>
              <dd>{formatCell(sd(residuals))} km/h</dd>
            </div>
            <div>
              <dt>Mean ratio</dt>
              <dd>
                {formatCell(
                  mean(
                    rows
                      .map((row) => row.ratio_forest_tm)
                      .filter((value): value is number => typeof value === "number"),
                  ),
                )}
              </dd>
            </div>
          </dl>
          <figure className="chart-figure">
            <p className="chart-title">Forest speed relative to the treadmill line</p>
            <div className="residual playground-residual">
              {rows.map((row) => {
                const id = typeof row.athlete_id === "string" ? row.athlete_id : "";
                const residual = row.residual_forest_kmh as number;
                const width = (Math.abs(residual) / max) * 50;
                const positive = residual >= 0;
                return (
                  <button
                    key={id}
                    type="button"
                    className={selected === id ? "is-active" : ""}
                    aria-pressed={selected === id}
                    onClick={() => onSelect(id)}
                  >
                    <span className="residual-code">{id}</span>
                    <span className="residual-track">
                      <span className="residual-zero" />
                      <span
                        className="residual-bar"
                        style={
                          positive
                            ? { left: "50%", width: `${width}%` }
                            : { right: "50%", width: `${width}%` }
                        }
                      />
                    </span>
                    <span className="residual-value">
                      {residual > 0 ? "+" : ""}
                      {formatCell(residual)}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="finding-note">
              {chosen
                ? `${chosen.athlete_id} ran ${formatCell(
                    typeof chosen.ratio_forest_tm === "number" ? chosen.ratio_forest_tm * 100 : null,
                  )}% of treadmill speed, ${formatSigned(chosen.residual_forest_kmh)} km/h from the fitted line.`
                : "Click an athlete to open both tests. Bars are km/h faster or slower in the forest than the treadmill line predicts."}
            </p>
          </figure>
        </>
      ) : (
        <p>Not enough complete pairs for a leftover chart.</p>
      )}
    </div>
  );
}

function formatSigned(value: Row[string] | undefined): string {
  if (typeof value !== "number") return "—";
  const text = formatCell(value);
  return value > 0 ? `+${text}` : text;
}
