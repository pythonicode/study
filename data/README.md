# Data

Datasets, processing notes, and analysis for the study go here.

The public site is in `www/` and does not read this folder. Publish a result by writing it into a note under `www/content/posts/`.

# Forest vs treadmill lactate study - analysis tables

19 athletes with BOTH forest and treadmill data. IDs (P01-P20, P09 unused) match athlete_mapping.csv.
Names are deliberately absent from these files. Join everything on `athlete_id` (+ `stage` = `rep` 1-5).

## treadmill_stages.parquet (one row per athlete x stage, 95 rows)

athlete_id, stage (1-5), site (CHP | IFK), speed_kmh_set (raw dial speed, uncorrected),
lactate_mmol (end of stage), hr_bpm (nullable; null = not recorded), rpe_borg,
lactate_flag (suspect_low | suspect_first_sample | null), note (free text from the results sheet).

## treadmill_sessions.parquet (one row per athlete)

athlete_id, site, test_date (not yet filled in), grade_pct (2.0), treadmill_id, hr_recorded.

## treadmill_calibration.parquet (one row per site)

speed_factor_no_load / speed_factor_loaded: set speed -> true belt speed.
IFK = 0.964 / 0.943 (measured). CHP = null (not measured; treat as 1.0 unless calibrated).
Adjusted speeds (Minetti grade + Pugh air resistance + belt factor) are NOT stored; compute them in code.

## forest_reps.parquet (one row per athlete x rep, 95 rows)

short_count, long_count, nominal_distance_m (240 m short / 445 m long),
total_time_s, adj_time_s (duplicate sections averaged = one 685 m loop),
gps_distance_m, adj_gps_distance_m, lactate_mmol, rpe_borg,
hr_bpm (avg of last 60 s of rep), hr_flag (dropout | lag | suspect_low | null),
lactate_flag (suspect_high | null), start_type (standing | flying = ran straight into the rep from the crossing), note.
Pace is not stored: pace_s_per_km = total_time_s / nominal_distance_m \* 1000; adjusted = adj_time_s / 0.685.

## forest_sessions.parquet (one row per athlete)

session_date, protocol_variant (1-1 | 2-1), conditions_note, hr_recorded.

## survey.parquet (one row per athlete, 20 rows)

athlete_id, age_years, sex (male | female), bmi, sports_gymnasium,
start_age_years, preferred_discipline (forest | no_preference),
self_rating_running / self_rating_navigation (1-5),
terrain_strength (tough | runnable | no_difference),
training_hours_per_week, orienteering_hours_per_week, alt_training_hours_per_week,
sessions_per_week (numeric midpoints of the range answers),
the matching *_raw columns with the original range text,
orienteering_sessions_per_week, strength_sessions_per_week, interval_sessions_per_week,
km_per_week, elevation_m_per_week, altitude_last_2y,
hr_monitor_use (none | some | all), hr_monitor_type (none | chest | wrist | arm_optical),
ankle_tape / ankle_brace (yes | sometimes | no), injury_2wk_off, injury_regions (semicolon-separated),
sports_surgery, competition_shoe_studded, reports_nomio_use.

P09 filled in the survey and has no treadmill or forest sessions. Names are not included.

## Corrections vs the results sheet

- P12 forest HR: sheet row held another athlete's values; replaced with values from his own file (125,125,135,144,149).
- P08 forest HR: sheet row had 6 values (included warm-up loop); reps 1-5 = 183,186,190,190,195.
- P19 forest rep 5 HR set to null (sensor dropout).
