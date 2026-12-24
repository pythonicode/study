import { athleteMeasures, surveyRow, type Row } from "./data";
import { withResiduals } from "./stats";

export type SpeedFilters = {
  adjusted: boolean;
  hideFlags: boolean;
  hideLow: boolean;
  site: string;
  sex: string;
};

export const DEFAULT_FILTERS: SpeedFilters = {
  adjusted: false,
  hideFlags: false,
  hideLow: false,
  site: "all",
  sex: "all",
};

export function filteredMeasures(
  tables: Record<string, Row[]>,
  filters: SpeedFilters,
): Row[] {
  const rows = athleteMeasures(tables, filters.adjusted).filter((row) => {
    if (typeof row.tm_v4_kmh !== "number" || typeof row.forest_v4_kmh !== "number") {
      return false;
    }
    if (filters.hideFlags && row.forest_condition_flag) return false;
    if (filters.hideLow && (row.tm_low_confidence || row.forest_low_confidence)) return false;
    if (filters.site !== "all" && row.tm_site !== filters.site) return false;
    if (filters.sex !== "all") {
      const survey =
        typeof row.athlete_id === "string" ? surveyRow(tables, row.athlete_id) : undefined;
      if (survey?.sex !== filters.sex) return false;
    }
    return true;
  });
  return withResiduals(rows);
}
