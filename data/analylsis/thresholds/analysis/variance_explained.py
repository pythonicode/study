"""How much of forest speed@4mmol is explained by treadmill speed@4mmol (controlling for sex),
with bootstrap CIs, plus an estimate of how much of the unexplained part is measurement noise."""
import sys, numpy as np, pandas as pd
from scipy import stats
sys.path.insert(0, 'analysis'); from speed_at_4mmol import speed_at, add_flat_speed
rng = np.random.default_rng(42); B = 20000
FEMALE = {'P03', 'P07', 'P08'}
RES = sys.argv[1] if len(sys.argv) > 1 else 'results/speed_at_4mmol.parquet'
r = pd.read_parquet(RES)
ts = add_flat_speed(pd.read_parquet('out/treadmill_stages.parquet')); fr = pd.read_parquet('out/forest_reps.parquet')
fr['speed_kmh'] = 685 / fr.adj_time_s * 3.6

def jack_se(df, col):  # jackknife SE of speed@4 per athlete (same exclusions as main script)
  out = {}
  for a, g in df.groupby('athlete_id'):
    g = g.dropna(subset=['lactate_mmol']); g = g[g.lactate_flag.isna()]
    v, la = g[col].to_numpy(float), g.lactate_mmol.to_numpy(float); n = len(v)
    th = np.array([speed_at(np.delete(v, j), np.delete(la, j)) for j in range(n)])
    th = th[np.isfinite(th)]; m = len(th)
    out[a] = np.sqrt((m - 1) / m * np.sum((th - th.mean())**2)) if m > 1 else np.nan
  return pd.Series(out)

r['female'] = r.athlete_id.isin(FEMALE).astype(float)
r['tm_se'] = r.athlete_id.map(jack_se(ts, 'speed_kmh_flat')); r['f_se'] = r.athlete_id.map(jack_se(fr, 'speed_kmh'))

def fit(d):
  X = np.c_[np.ones(len(d)), d.female, d.tm_v4_kmh]; y = d.forest_v4_kmh.to_numpy()
  b, *_ = np.linalg.lstsq(X, y, rcond=None); res = y - X @ b
  Xs = X[:, :2]; bs, *_ = np.linalg.lstsq(Xs, y, rcond=None); res_s = y - Xs @ bs
  r2_full = 1 - res.var() / y.var(); r2_sex = 1 - res_s.var() / y.var()
  partial_r2 = 1 - res.var() / res_s.var()        # share of the sex-adjusted variance explained by treadmill
  r2_tm_only = stats.pearsonr(d.tm_v4_kmh, y)[0]**2
  return dict(slope=b[2], r2_full=r2_full, r2_sex=r2_sex, partial_r2=partial_r2, r2_tm_only=r2_tm_only)

def report(d, label):
  est = fit(d); boots = []
  for _ in range(B):
    s = d.sample(len(d), replace=True, random_state=rng.integers(1e9))
    if s.female.nunique() < 2 or s.tm_v4_kmh.nunique() < 3: continue
    boots.append(fit(s))
  bt = pd.DataFrame(boots)
  # partial-r CI via Fisher z as a second opinion
  n = len(d); pr = np.sqrt(est['partial_r2']) * np.sign(est['slope']); z = np.arctanh(pr); se = 1 / np.sqrt(n - 3 - 1)
  lo, hi = np.tanh(z - 1.96 * se), np.tanh(z + 1.96 * se)
  # attenuation: reliability of each measure within sex groups
  def rel(v, se):
    within = d.groupby('female')[v].transform(lambda x: x - x.mean()).var(ddof=1) * (n - 1) / (n - 2)
    return max(0.0, 1 - np.nanmean(d[se]**2) / within)
  rel_t, rel_f = rel('tm_v4_kmh', 'tm_se'), rel('forest_v4_kmh', 'f_se')
  dis = pr / np.sqrt(rel_t * rel_f) if rel_t > 0 and rel_f > 0 else np.nan
  q = lambda k: (np.percentile(bt[k], 2.5), np.percentile(bt[k], 97.5))
  print(f'\n=== {label} (n={n}) ===')
  print(f"Treadmill alone explains          R2 = {est['r2_tm_only']:.2f}  95% CI {q('r2_tm_only')[0]:.2f}-{q('r2_tm_only')[1]:.2f}")
  print(f"Sex alone explains                R2 = {est['r2_sex']:.2f}")
  print(f"Sex + treadmill                   R2 = {est['r2_full']:.2f}  95% CI {q('r2_full')[0]:.2f}-{q('r2_full')[1]:.2f}")
  print(f"Treadmill, beyond sex (partial R2)    = {est['partial_r2']:.2f}  95% CI {q('partial_r2')[0]:.2f}-{q('partial_r2')[1]:.2f}  "
        f"(Fisher-z: {max(lo,0)**2:.2f}-{hi**2:.2f})")
  print(f"=> unexplained by treadmill (sex-adjusted) = {1-est['partial_r2']:.0%}  (95% CI {1-q('partial_r2')[1]:.0%}-{1-q('partial_r2')[0]:.0%})")
  print(f"Slope: +1 km/h treadmill -> +{est['slope']:.2f} km/h forest  (95% CI {q('slope')[0]:.2f}-{q('slope')[1]:.2f})")
  print(f"Measurement reliability (within sex): treadmill {rel_t:.2f}, forest {rel_f:.2f}; "
        f"noise-corrected partial r = {dis:.2f} -> partial R2 ~ {min(dis,1)**2:.2f}")
  print(f"Mean jackknife SE: treadmill {d.tm_se.mean():.2f} km/h, forest {d.f_se.mean():.2f} km/h")

report(r[r.forest_condition_flag.isna()], 'Excluding outlier conditions (Guilhem, Johan)')
report(r, 'All athletes')
