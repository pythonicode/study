import sys,numpy as np,pandas as pd; from scipy import stats
sys.path.insert(0,'analysis'); from speed_at_4mmol import speed_at
from sklearn.isotonic import IsotonicRegression
ts=pd.read_parquet('out/treadmill_stages.parquet'); fr=pd.read_parquet('out/forest_reps.parquet'); r=pd.read_parquet('results/speed_at_4mmol.parquet')
fr['speed_kmh']=685/fr.adj_time_s*3.6
def at4(x,y,L=4.0):  # value of y where (monotone) lactate x == 4, interpolate on log lactate
  o=np.argsort(x); x=np.asarray(x)[o]; y=np.asarray(y,float)[o]
  for i in range(len(x)-1):
    if x[i]<=L<=x[i+1] and x[i+1]>x[i]:
      f=(np.log(L)-np.log(x[i]))/(np.log(x[i+1])-np.log(x[i])); return y[i]+f*(y[i+1]-y[i])
  return np.nan
def per(df,spcol,valcol):
  out={}
  for a,g in df.groupby('athlete_id'):
    g=g[g.lactate_flag.isna()].dropna(subset=['lactate_mmol',valcol]).sort_values(spcol)
    if len(g)<3: out[a]=np.nan; continue
    iso=IsotonicRegression().fit_transform(g[spcol],g.lactate_mmol)
    out[a]=at4(iso,g[valcol].values)
  return pd.Series(out)
def paired(name,t,f):
  d=pd.concat([t.rename('tm'),f.rename('forest')],axis=1).dropna()
  w=stats.wilcoxon(d.forest,d.tm) if len(d)>5 else None
  print(f'{name}: n={len(d)} treadmill {d.tm.mean():.2f} vs forest {d.forest.mean():.2f}  diff {(d.forest-d.tm).mean():+.2f} (SD {(d.forest-d.tm).std():.2f})  forest>tm in {(d.forest>d.tm).sum()}/{len(d)}  Wilcoxon p={w.pvalue:.4f}' if w else name)
# 1 easy-pace lactate
paired('Lactate rep/stage 1 (mmol)',ts[ts.stage==1].set_index('athlete_id').lactate_mmol,fr[fr.rep==1].set_index('athlete_id').lactate_mmol)
# 2 Borg at 4 mmol
paired('Borg at 4 mmol',per(ts,'speed_kmh_set','rpe_borg'),per(fr,'speed_kmh','rpe_borg'))
# 3 HR at 4 mmol
fr2=fr[fr.hr_flag.isna()]
paired('HR at 4 mmol (clean forest HR only)',per(ts,'speed_kmh_set','hr_bpm'),per(fr2,'speed_kmh','hr_bpm'))
# 4 curve steepness: d ln(lactate) / d (speed relative to v4)
def steep(df,spcol):
  out={}
  for a,g in df.groupby('athlete_id'):
    g=g[g.lactate_flag.isna()].dropna(subset=['lactate_mmol']); v4=r.set_index('athlete_id').loc[a,'tm_v4_kmh' if spcol=='speed_kmh_set' else 'forest_v4_kmh']
    x=g[spcol]/v4; out[a]=np.polyfit(x,np.log(g.lactate_mmol),1)[0]
  return pd.Series(out)
paired('Curve steepness (dlnLa per 100% v4)',steep(ts,'speed_kmh_set'),steep(fr,'speed_kmh'))
# 5 range of relative intensities covered
for nm,df,col,c in [('treadmill',ts,'speed_kmh_set','tm_v4_kmh'),('forest',fr,'speed_kmh','forest_v4_kmh')]:
  m=df.merge(r[['athlete_id',c]]); m['rel']=m[col]/m[c]; g=m.groupby('athlete_id').rel
  print(f'{nm}: first stage at {g.min().mean():.0%} of v4, last at {g.max().mean():.0%} of v4')
# 6 ratio vs survey
S={'P20':('Runnable',4,3,10,'3-4'),'P18':('Tough',2,4,6,'1-2'),'P15':('Tough',2,4,4,'4-5'),'P02':('Runnable',4,3,5,'1-2'),'P07':('No Difference',3,4,3,'2-3'),'P12':('Runnable',4,3,5,'2-3'),'P01':('Tough',2,4,4,'1-2'),'P04':('Runnable',3,4,2,'1-2'),'P11':('Tough',3,4,10,'2-3'),'P14':('Tough',3,4,6,'1-2'),'P13':('Tough',4,3,15,'4-5'),'P06':('Tough',3,3,8,'2-3'),'P10':('Tough',2,4,11,'2-3'),'P05':('Runnable',4,2,9,'2-3')}
sv=pd.DataFrame(S,index=['terrain','run_self','nav_self','start_age','o_hours']).T
d=r.set_index('athlete_id')[['ratio_forest_tm','forest_condition_flag']].join(sv,how='inner'); d=d[d.forest_condition_flag.isna()]
print('\nratio by terrain preference:'); print(d.groupby('terrain').ratio_forest_tm.agg(['mean','count']).round(3))
for c in ['run_self','nav_self','start_age']:
  rho,p=stats.spearmanr(d[c].astype(float),d.ratio_forest_tm); print(f'ratio vs {c}: rho={rho:.2f} p={p:.2f} n={len(d)}')
d['oh']=d.o_hours.map({'1-2':1.5,'2-3':2.5,'3-4':3.5,'4-5':4.5}); rho,p=stats.spearmanr(d.oh,d.ratio_forest_tm); print(f'ratio vs orienteering hours/wk: rho={rho:.2f} p={p:.2f}')
