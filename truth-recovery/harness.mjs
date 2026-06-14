// harness.mjs -- Wire AS-Logic's OWN calculateMetaAnalysis against the seeded
// known-truth OUTLIER-contaminated DGP, and MEASURE whether it recovers the
// true mu under outliers (the honest test of a "Robust Meta-Analysis" claim).
//
// We compare, on identical contaminated datasets:
//   - AS-Logic engine (DerSimonian-Laird RE + HKSJ SE)   [method under test]
//   - a reference plain DL RE pooled estimate            [non-robust baseline]
//   - a reference Tukey-bisquare robust pooled estimate  [what "robust" implies]
// and report bias / RMSE of the pooled mu vs truth, plus HKSJ CI coverage.
//
// Truth-first finding: AS-Logic has NO outlier guard (no down-weighting,
// winsorization, or M-estimation in its source). We therefore EXPECT it to
// track plain DL -- not the robust estimator -- under contamination, and we
// report that as-measured.
//
// Run: node truth-recovery/harness.mjs

import { calculateMetaAnalysis } from "./engine.mjs";
import { makeRng, generateContaminated, toAsLogicTrials } from "./dgp-outlier.mjs";

// --- reference estimators (NOT from the repo; baselines for comparison) ---

function dlPool(studies) {
  const y = studies.map(s => s.logHR);
  const v = studies.map(s => s.se * s.se);
  const k = y.length;
  let sw = 0, swy = 0, sw2 = 0;
  for (let i = 0; i < k; i++) { const w = 1 / v[i]; sw += w; swy += w * y[i]; sw2 += w * w; }
  const muFE = swy / sw;
  let Q = 0; for (let i = 0; i < k; i++) Q += (1 / v[i]) * (y[i] - muFE) ** 2;
  const c = sw - sw2 / sw;
  const tau2 = Math.max(0, (Q - (k - 1)) / c);
  let swr = 0, swry = 0;
  for (let i = 0; i < k; i++) { const w = 1 / (v[i] + tau2); swr += w; swry += w * y[i]; }
  return swry / swr;
}

// Tukey-bisquare robust location on the log-effect estimates (IRLS). This is
// what an outlier-ROBUST meta-analysis would look like; AS-Logic does NOT do it.
function tukeyPool(studies, cTune = 4.685) {
  const y = studies.map(s => s.logHR);
  const v = studies.map(s => s.se * s.se);
  const k = y.length;
  // start at inverse-variance mean
  let sw = 0, swy = 0; for (let i = 0; i < k; i++) { const w = 1 / v[i]; sw += w; swy += w * y[i]; }
  let mu = swy / sw;
  // robust scale (MAD of standardized residuals)
  for (let iter = 0; iter < 50; iter++) {
    const r = y.map((yi, i) => (yi - mu) / Math.sqrt(v[i]));
    const absr = r.map(Math.abs).sort((a, b) => a - b);
    const mad = (absr[Math.floor(k / 2)] || 1e-9) / 0.6745 || 1e-9;
    let num = 0, den = 0;
    for (let i = 0; i < k; i++) {
      const u = r[i] / (cTune * mad);
      const w = Math.abs(u) < 1 ? (1 - u * u) ** 2 : 0; // bisquare weight
      const wi = (w / v[i]);
      num += wi * y[i]; den += wi;
    }
    const muNew = den > 0 ? num / den : mu;
    if (Math.abs(muNew - mu) < 1e-9) { mu = muNew; break; }
    mu = muNew;
  }
  return mu;
}

export function run({ nReps = 4000, mu = -0.5, tau = 0.15, k = 8, eps = 0.2,
                      shift = 1.5, seed = 20260614 } = {}) {
  const rng = makeRng(seed);
  let asBias = 0, dlBias = 0, tkBias = 0;
  let asSq = 0, dlSq = 0, tkSq = 0;
  let asCover = 0;
  const muTrue = mu;

  for (let r = 0; r < nReps; r++) {
    const studies = generateContaminated(rng, { mu, tau, k, eps, shift });
    const trials = toAsLogicTrials(studies);

    const res = calculateMetaAnalysis(trials);
    const asMu = res.pooledLogHR;
    const dlMu = dlPool(studies);
    const tkMu = tukeyPool(studies);

    asBias += asMu - muTrue; dlBias += dlMu - muTrue; tkBias += tkMu - muTrue;
    asSq += (asMu - muTrue) ** 2; dlSq += (dlMu - muTrue) ** 2; tkSq += (tkMu - muTrue) ** 2;

    // AS-Logic HKSJ CI coverage of the TRUE mu (on log scale)
    const lo = Math.log(res.pooledLower), hi = Math.log(res.pooledUpper);
    if (lo <= muTrue && muTrue <= hi) asCover += 1;
  }

  return {
    nReps, mu, tau, k, eps, shift,
    asLogic_bias: asBias / nReps,
    dl_bias: dlBias / nReps,
    tukey_bias: tkBias / nReps,
    asLogic_rmse: Math.sqrt(asSq / nReps),
    dl_rmse: Math.sqrt(dlSq / nReps),
    tukey_rmse: Math.sqrt(tkSq / nReps),
    asLogic_vs_tukey_rmse_ratio: Math.sqrt(asSq / nReps) / Math.sqrt(tkSq / nReps),
    asLogic_equals_dl: Math.abs(asBias - dlBias) / nReps < 1e-9,
    asLogic_hksj_coverage_of_truth: asCover / nReps,
  };
}

const _entry = process.argv[1] || "";
if (import.meta.url.endsWith(_entry.replace(/\\/g, "/"))) {
  console.log(JSON.stringify(run(), null, 2));
}
