"""Normalise forest speed@4mmol to a common date using Adjust (P20) two forest tests.
Assumption (per study lead): forest speed@4 changes linearly per day, same relative rate for everyone.
  rate = (v4_test2 / v4_test1 - 1) / days_between      (relative change per day)
  forest_v4_adj = forest_v4 / (1 + rate * (test_date - REF_DATE))
REF_DATE = Adjust's first test (2026-10-01). Treadmill values are not date-adjusted (no treadmill retest / dates)."""
import sys, numpy as np, pandas as pd
sys.path.insert(0, 'analysis'); from speed_at_4mmol import estimate
REF = pd.Timestamp('2026-10-01')
# Adjust test 2 (2026-12-04): adjusted rep times (s) and lactate; rep 3 lactate flagged suspect -> excluded
t2 = np.array([244, 227, 204, 189, 178]); la2 = np.array([0.4, 1.4, 1.4, 4.2, 9.3]); keep = np.array([1, 1, 0, 1, 1], bool)
v2, rng2, _ = estimate((685 / t2 * 3.6)[keep], la2[keep])
r = pd.read_parquet('results/speed_at_4mmol.parquet')
fs = pd.read_parquet('out/forest_sessions.parquet')[['athlete_id', 'session_date']]
r = r.merge(fs, on='athlete_id')
v1 = float(r.loc[r.athlete_id == 'P20', 'forest_v4_kmh'].iloc[0])
days = (pd.Timestamp('2026-12-04') - REF).days
rate = (v2 / v1 - 1) / days
r['days_from_ref'] = (r.session_date - REF).dt.days
r['date_factor'] = 1 + rate * r.days_from_ref
r['forest_v4_raw_kmh'] = r.forest_v4_kmh
r['forest_v4_kmh'] = r.forest_v4_raw_kmh / r.date_factor
r['ratio_forest_tm'] = r.forest_v4_kmh / r.tm_v4_kmh
r['diff_tm_minus_forest_kmh'] = r.tm_v4_kmh - r.forest_v4_kmh
r.to_parquet('results/speed_at_4mmol_date_adjusted.parquet', index=False)
r.assign(session_date=r.session_date.dt.date).round(3).to_csv('results/speed_at_4mmol_date_adjusted.csv', index=False)
print(f'Adjust forest v4: test1 {v1:.2f} km/h (2026-10-01), test2 {v2:.2f} km/h (2026-12-04, LOO range {rng2:.2f})')
print(f'=> {v2/v1-1:+.1%} over {days} days = {rate*100:+.3f} %/day ({rate*v1:+.4f} km/h/day at his speed)')
print(r[['athlete_id', 'session_date', 'days_from_ref', 'date_factor', 'forest_v4_raw_kmh', 'forest_v4_kmh', 'tm_v4_kmh', 'ratio_forest_tm']]
      .sort_values('session_date').assign(session_date=lambda d: d.session_date.dt.date).round(3).to_string(index=False))
