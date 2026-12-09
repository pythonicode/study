"""Speed at 4.0 mmol/L lactate for forest and treadmill tests.

Method (identical for both conditions):
  1. Drop lactate samples flagged at testing (lactate_flag not null).
  2. Sort by speed and make lactate monotone non-decreasing (isotonic regression).
  3. Linear interpolation of log(lactate) vs speed between the two points that bracket 4.0 mmol/L.
     No extrapolation: if 4.0 is not bracketed the value is missing.
  4. Uncertainty = leave-one-out range: recompute after dropping each stage/rep in turn;
     range = max - min of those values. low_confidence if range > 0.5 km/h.

Speeds: treadmill = flat-equivalent speed = set speed x belt factor (IFK 0.943) x Minetti 2% grade factor (no air resistance);
        forest = adjusted loop speed = 685 m / adj_time_s (km/h).
Usage: python speed_at_4mmol.py <dir with parquet tables> <output dir>
"""
import sys, os, numpy as np, pandas as pd
from sklearn.isotonic import IsotonicRegression
from scipy import stats

L = 4.0
LOW_CONF_KMH = 0.5
# Treadmill -> flat-ground-equivalent speed: true belt speed x Minetti (2002) grade factor, no air resistance.
def minetti(i): return 155.4*i**5 - 30.4*i**4 - 43.3*i**3 + 46.3*i**2 + 19.5*i + 3.6   # J/kg/m
GRADE_FACTOR = minetti(0.02) / minetti(0.0)          # 2 % grade, both sites
BELT_FACTOR = {'IFK': 0.943, 'CHP': 1.0}             # IFK loaded slowdown; CHP assumed calibrated
def add_flat_speed(ts):
    ts = ts.copy(); ts['speed_kmh_flat'] = ts.speed_kmh_set * ts.site.astype(str).map(BELT_FACTOR) * GRADE_FACTOR
    return ts
OUTLIERS = {'P05': 'outlier_fast', 'P16': 'outlier_slow'}   # forest conditions

def speed_at(v, la, level=L):
    if len(v) < 2: return np.nan
    o = np.argsort(v); v, la = np.asarray(v)[o], np.asarray(la)[o]
    iso = IsotonicRegression(increasing=True).fit_transform(v, la)
    if not (iso.min() <= level <= iso.max()): return np.nan
    for i in range(len(v) - 1):
        if iso[i] <= level <= iso[i + 1] and iso[i + 1] > iso[i]:
            y0, y1 = np.log(iso[i]), np.log(iso[i + 1])
            return v[i] + (np.log(level) - y0) / (y1 - y0) * (v[i + 1] - v[i])
    return np.nan

def estimate(v, la):
    est = speed_at(v, la)
    loo = [speed_at(np.delete(v, j), np.delete(la, j)) for j in range(len(v))]
    loo = np.array(loo, float)
    rng = np.nanmax(loo) - np.nanmin(loo) if np.isfinite(loo).sum() > 1 else np.nan
    return est, rng, int(np.isnan(loo).sum())

def per_athlete(df, speed_col, idx_col, use_flags=True):
    out = []
    for a, g in df.groupby('athlete_id'):
        g = g.dropna(subset=['lactate_mmol'])
        n_flag = int(g.lactate_flag.notna().sum())
        if use_flags: g = g[g.lactate_flag.isna()]
        est, rng, n_unbr = estimate(g[speed_col].to_numpy(float), g.lactate_mmol.to_numpy(float))
        out.append(dict(athlete_id=a, v4_kmh=est, loo_range_kmh=rng, n_points=len(g),
                        n_flagged_excluded=n_flag if use_flags else 0, loo_unbracketed=n_unbr))
    r = pd.DataFrame(out)
    r['low_confidence'] = (r.loo_range_kmh > LOW_CONF_KMH) | r.v4_kmh.isna()
    # loo_unbracketed = how many single-point removals leave 4.0 unbracketed (informational: 4 mmol sits next to the first/last point)
    return r

def main(src, dst):
    os.makedirs(dst, exist_ok=True)
    ts = add_flat_speed(pd.read_parquet(f'{src}/treadmill_stages.parquet'))
    fr = pd.read_parquet(f'{src}/forest_reps.parquet')
    fr['speed_kmh'] = 685 / fr.adj_time_s * 3.6
    t = per_athlete(ts, 'speed_kmh_flat', 'stage').add_prefix('tm_').rename(columns={'tm_athlete_id': 'athlete_id'})
    f = per_athlete(fr, 'speed_kmh', 'rep').add_prefix('forest_').rename(columns={'forest_athlete_id': 'athlete_id'})
    res = t.merge(f, on='athlete_id')
    res = res.merge(ts.groupby('athlete_id').site.first().astype(str).rename('tm_site'), on='athlete_id')
    res['forest_condition_flag'] = res.athlete_id.map(OUTLIERS)
    res['ratio_forest_tm'] = res.forest_v4_kmh / res.tm_v4_kmh
    res['diff_tm_minus_forest_kmh'] = res.tm_v4_kmh - res.forest_v4_kmh
    res.to_parquet(f'{dst}/speed_at_4mmol.parquet', index=False)
    res.round(3).to_csv(f'{dst}/speed_at_4mmol.csv', index=False)

    lines = []
    def corr(sub, label):
        sub = sub.dropna(subset=['tm_v4_kmh', 'forest_v4_kmh'])
        r, p = stats.pearsonr(sub.tm_v4_kmh, sub.forest_v4_kmh)
        rho, ps = stats.spearmanr(sub.tm_v4_kmh, sub.forest_v4_kmh)
        b = np.polyfit(sub.tm_v4_kmh, sub.forest_v4_kmh, 1)
        lines.append(f'{label}: n={len(sub)}  Pearson r={r:.2f} (p={p:.3f})  Spearman rho={rho:.2f} (p={ps:.3f})  '
                     f'forest = {b[0]:.2f} x treadmill {b[1]:+.2f}  ratio mean {sub.ratio_forest_tm.mean():.3f} '
                     f'(SD {sub.ratio_forest_tm.std():.3f})  tm-forest mean {sub.diff_tm_minus_forest_kmh.mean():.2f} km/h')
    corr(res, 'All athletes')
    noout = res[res.forest_condition_flag.isna()]
    corr(noout, 'Excluding outlier conditions')
    corr(noout[~noout.tm_low_confidence & ~noout.forest_low_confidence], 'Excl. outliers and low-confidence')
    for site in ['IFK', 'CHP']:
        s = noout[noout.tm_site == site]
        if len(s) > 3: corr(s, f'Site {site} only (excl. outliers)')
    # sensitivity: keep flagged samples
    t2 = per_athlete(ts, 'speed_kmh_flat', 'stage', use_flags=False)[['athlete_id', 'v4_kmh']].rename(columns={'v4_kmh': 'tm_v4_keepflags'})
    f2 = per_athlete(fr, 'speed_kmh', 'rep', use_flags=False)[['athlete_id', 'v4_kmh']].rename(columns={'v4_kmh': 'forest_v4_keepflags'})
    sens = res[['athlete_id', 'tm_v4_kmh', 'forest_v4_kmh']].merge(t2).merge(f2)
    changed = sens[(abs(sens.tm_v4_kmh - sens.tm_v4_keepflags) > 0.01) | (abs(sens.forest_v4_kmh - sens.forest_v4_keepflags) > 0.01)]
    lines.append('\nSensitivity (flagged samples kept instead of excluded):\n' + changed.round(2).to_string(index=False))
    rep = '\n'.join(lines)
    open(f'{dst}/summary.txt', 'w').write(rep)
    print(res[['athlete_id', 'tm_site', 'tm_v4_kmh', 'tm_loo_range_kmh', 'forest_v4_kmh', 'forest_loo_range_kmh',
               'tm_low_confidence', 'forest_low_confidence', 'forest_condition_flag', 'ratio_forest_tm']].round(2).to_string(index=False))
    print(); print(rep)

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'out', sys.argv[2] if len(sys.argv) > 2 else 'results')
