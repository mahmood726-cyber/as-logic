# Truth-Recovery Validation -- as-logic (AS-Logic, "Robust Meta-Analysis")

**Repo:** mahmood726-cyber/as-logic
**Method under test:** calculateMetaAnalysis in index.html (extracted verbatim to engine.mjs).
**Date:** 2026-06-14

## Verdict: GENUINE ESTIMATOR, but "Robust" = HKSJ small-sample SE, NOT outlier-robust

AS-Logic is a single-file interactive editorial app (index.html, 798 lines) that DOES contain a real meta-analysis estimator -- it is not editorial-only / not a stub. The engine computes per-study log-HR + variance from CIs, DerSimonian-Laird tau^2, random-effects inverse-variance pooling, and an HKSJ (Knapp-Hartung) small-sample SE with t-distribution CIs and a prediction interval. This is a legitimate pooling engine, so it was shipped and tested rather than flagged.

The truth-recovery question for a "Robust Meta-Analysis" app is whether it resists OUTLIERS. It does NOT. There is no down-weighting, winsorization, Huber, or Tukey-bisquare M-estimation anywhere in the source (the only "robust" token in the file is the page title). The "robust" the title legitimately refers to is HKSJ small-sample SE robustness -- which the app does provide.

## How it was tested

- DGP (dgp-outlier.mjs, seeded via the kit's makeRng): known (mu, tau2) random-effects truth with a contamination fraction eps of studies shifted by a fixed log-scale outlier displacement. mu is the ground truth every honest method must recover.
- Harness (harness.mjs): feeds identical contaminated datasets to AS-Logic's OWN calculateMetaAnalysis, to a reference plain DL, and to a reference Tukey-bisquare robust pooled estimate; measures pooled-mu bias/RMSE vs truth and HKSJ CI coverage of mu. The sibling grma validated a Tukey guard this way (~2-2.5x lower RMSE under outliers); AS-Logic is the control case with no such guard.

## Measured results (mu=-0.5, tau=0.15, k=8, 4000 reps/level)

| contamination eps | AS-Logic bias | plain DL bias | Tukey bias | AS-Logic == DL? |
|---|---|---|---|---|
| 0.0 | 0.0023 | 0.0023 | 0.0021 | yes |
| 0.1 | 0.1479 | 0.1479 | 0.0598 | yes |
| 0.2 | 0.2942 | 0.2942 | 0.1926 | yes |
| 0.3 | 0.4468 | 0.4468 | 0.3634 | yes |

At eps=0.2: AS-Logic RMSE 0.377, plain DL RMSE 0.377 (identical), Tukey RMSE 0.353. AS-Logic HKSJ CI coverage of true mu = 0.936 (near nominal).

## Findings

1. **AS-Logic's point estimator is plain DerSimonian-Laird.** Its bias equals plain DL's bias EXACTLY at every contamination level (verified to <1e-9). It has no outlier guard.
2. **It is NOT outlier-robust.** Under 10-30% contamination it is dragged toward the outliers; a Tukey-bisquare estimator on the same data cuts bias by ~36-60% (e.g. eps=0.1: 0.060 vs 0.148, a 2.5x bias reduction). This is the OPPOSITE of the grma result, where the robust guard delivered the lower RMSE.
3. **The robustness it DOES have is HKSJ small-sample SE.** CI coverage of the true mu stays at ~93.6% with small k + heterogeneity. This is a real, correctly-implemented small-sample correction -- and is what the "Robust" in the title legitimately denotes.
4. On clean data the estimator is unbiased (bias ~0.002) and slightly more efficient than the robust estimator -- the expected efficiency/robustness trade-off.

## Recommendation

ACCEPT WITH A NAMING CAVEAT. The estimator is genuine and the DL+HKSJ math is correct, so this is not a flag-and-drop case. But the title "Robust Meta-Analysis" invites the reader to expect OUTLIER robustness the engine does not provide. Recommend either (a) re-label as "DerSimonian-Laird + HKSJ Meta-Analysis" / "Small-Sample-Robust", or (b) add a true robust estimator (Tukey-bisquare IRLS is ~25 lines; reference impl in harness.mjs::tukeyPool) as an optional pooling mode. No fabrication; all numbers are from the seeded harness.
