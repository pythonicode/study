"use client";

import { SeriesChart, type Point } from "./Charts";
import {
  athleteMeasures,
  athletes,
  formatCell,
  formatPace,
  formatPaceMinutes,
  speedRow,
  surveyRow,
  type Row,
} from "./data";
import { withResiduals } from "./stats";

export function AthleteView({
  tables,
  id,
  onIdChange,
}: {
  tables: Record<string, Row[]>;
  id: string;
  onIdChange: (id: string) => void;
}) {
  const ids = athletes(tables);
  const stages = (tables.treadmill_stages ?? []).filter((row) => row.athlete_id === id);
  const reps = (tables.forest_reps ?? []).filter((row) => row.athlete_id === id);
  const treadmill = tables.treadmill_sessions?.find((row) => row.athlete_id === id);
  const forest = tables.forest_sessions?.find((row) => row.athlete_id === id);
  const survey = surveyRow(tables, id);
  const measures = withResiduals(athleteMeasures(tables)).find((row) => row.athlete_id === id);
  const speed = speedRow(tables, id);

  const lactate: { name: string; points: Point[] }[] = [
    { name: "Treadmill", points: series(stages, "speed_kmh_flat", "lactate_mmol", "stage") },
    { name: "Forest", points: series(reps, "speed_kmh", "lactate_mmol", "rep") },
  ];
  const heart: { name: string; points: Point[] }[] = [
    { name: "Treadmill", points: series(stages, "speed_kmh_flat", "hr_bpm", "stage") },
    { name: "Forest", points: series(reps, "speed_kmh", "hr_bpm", "rep") },
  ];
  const effort: { name: string; points: Point[] }[] = [
    { name: "Treadmill", points: series(stages, "speed_kmh_flat", "rpe_borg", "stage") },
    { name: "Forest", points: series(reps, "speed_kmh", "rpe_borg", "rep") },
  ];

  return (
    <div>
      <div className="playground-controls">
        <select aria-label="Athlete" value={id} onChange={(event) => onIdChange(event.target.value)}>
          {ids.map((athlete) => (
            <option key={athlete}>{athlete}</option>
          ))}
        </select>
      </div>
      <p className="playground-note">
        {treadmill?.site ? `Treadmill at ${treadmill.site}. ` : "No treadmill session. "}
        {typeof forest?.session_date === "string" ? `Forest on ${forest.session_date}. ` : "No forest session. "}
        {typeof forest?.protocol_variant === "string" ? `Protocol ${forest.protocol_variant}. ` : ""}
        {typeof forest?.conditions_note === "string" ? forest.conditions_note : ""}
      </p>
      {speed ? (
        <dl className="facts playground-facts">
          <Fact
            name="Treadmill 4 mmol/L"
            value={`${formatCell(speed.tm_v4_kmh)} km/h · ${formatPace(speed.tm_v4_kmh)}`}
          />
          <Fact
            name="Forest 4 mmol/L"
            value={`${formatCell(speed.forest_v4_kmh)} km/h · ${formatPace(speed.forest_v4_kmh)}`}
          />
          <Fact name="Forest / treadmill" value={formatCell(speed.ratio_forest_tm)} />
          <Fact name="Leftover" value={formatSigned(measures?.residual_forest_kmh)} />
          <Fact
            name="Predicted forest"
            value={
              typeof measures?.predicted_forest_v4_kmh === "number"
                ? `${formatCell(measures.predicted_forest_v4_kmh)} km/h`
                : "—"
            }
          />
        </dl>
      ) : null}
      {survey ? (
        <dl className="facts playground-facts">
          {(
            [
              ["Age", survey.age_years],
              ["Sex", survey.sex],
              ["BMI", survey.bmi],
              ["Training h / week", survey.training_hours_per_week],
              ["km / week", survey.km_per_week],
              ["Elevation m / week", survey.elevation_m_per_week],
              ["Terrain", survey.terrain_strength],
              ["Running rating", survey.self_rating_running],
              ["Navigation rating", survey.self_rating_navigation],
              ["Discipline", survey.preferred_discipline],
              ["Started", survey.start_age_years],
              ["Ankle tape", survey.ankle_tape],
              ["Injury, 2 weeks off", survey.injury_2wk_off],
              ["Injury regions", survey.injury_regions],
              ["Studded shoes", survey.competition_shoe_studded],
            ] as const
          ).map(([name, value]) => (
            <Fact key={name} name={name} value={formatCell(value)} />
          ))}
        </dl>
      ) : null}
      <div className="chart-pair">
        <SeriesChart title="Lactate" xLabel="km/h" yLabel="mmol/L" series={lactate} />
        <SeriesChart title="Heart rate" xLabel="km/h" yLabel="bpm" series={heart} />
      </div>
      <SeriesChart title="RPE" xLabel="km/h" yLabel="Borg" series={effort} />
      {stages.length > 0 ? (
        <SessionTable
          title="Treadmill stages"
          rows={stages}
          columns={[
            ["stage", "Stage"],
            ["speed_kmh_flat", "km/h"],
            ["pace_min_km", "Pace"],
            ["lactate_mmol", "Lactate"],
            ["hr_bpm", "HR"],
            ["rpe_borg", "RPE"],
            ["lactate_flag", "Flag"],
          ]}
        />
      ) : null}
      {reps.length > 0 ? (
        <SessionTable
          title="Forest reps"
          rows={reps}
          columns={[
            ["rep", "Rep"],
            ["short_count", "Short"],
            ["long_count", "Long"],
            ["speed_kmh", "km/h"],
            ["pace_min_km", "Pace"],
            ["lactate_mmol", "Lactate"],
            ["hr_bpm", "HR"],
            ["rpe_borg", "RPE"],
            ["start_type", "Start"],
            ["lactate_flag", "Lactate flag"],
            ["hr_flag", "HR flag"],
          ]}
        />
      ) : null}
    </div>
  );
}

function SessionTable({
  title,
  rows,
  columns,
}: {
  title: string;
  rows: Row[];
  columns: [string, string][];
}) {
  return (
    <div className="table-wrap">
      <p className="chart-title">{title}</p>
      <table className="data">
        <thead>
          <tr>
            {columns.map(([key, name]) => (
              <th key={key} className={key === "start_type" || key.endsWith("flag") ? undefined : "num"}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map(([key]) => (
                <td
                  key={key}
                  className={key === "start_type" || key.endsWith("flag") ? undefined : "num"}
                >
                  {key === "pace_min_km" ? formatPaceMinutes(row[key]) : formatCell(row[key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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

function series(rows: Row[], x: string, y: string, step: string): Point[] {
  return rows.flatMap((row) => {
    if (typeof row[x] !== "number" || typeof row[y] !== "number") return [];
    const flag = row.lactate_flag ?? row.hr_flag;
    const pace = formatPace(row[x]);
    return [
      {
        x: row[x],
        y: row[y],
        label: `${step} ${formatCell(row[step])} · ${formatCell(row[x])} km/h · ${pace}${
          flag ? ` · ${formatCell(flag)}` : ""
        }`,
      },
    ];
  });
}

function formatSigned(value: Row[string] | undefined): string {
  if (typeof value !== "number") return "—";
  const text = formatCell(value);
  return value > 0 ? `+${text}` : text;
}
