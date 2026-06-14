// dgp-outlier.mjs -- Standalone seeded known-truth DGP with OUTLIER
// CONTAMINATION on a known (mu, tau2), for testing AS-Logic's "Robust
// Meta-Analysis" claim.
//
// Model: k studies with true effects theta_i ~ N(mu, tau2), observed log-effects
//   y_i ~ N(theta_i, se_i^2). A fraction `eps` of studies are CONTAMINATED:
//   their observed y_i is shifted by a large +/- `shift` (a discordant outlier
//   trial), simulating a study that is grossly off (data error, different
//   population, fraud). An outlier-ROBUST pooled estimator should still recover
//   mu; a non-robust DL estimator gets dragged toward the outliers.
//
// Seeded via the kit's makeRng (vetted PRNG) -> fully reproducible.
// Truth-first: mu is the ground truth every honest method must recover.

import { makeRng } from "../../_kit/dgp.mjs";

function randn(rng) {
  let u1 = rng(), u2 = rng();
  if (u1 < 1e-12) u1 = 1e-12;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function drawSe(rng, seLo, seHi) {
  const lo = Math.log(seLo), hi = Math.log(seHi);
  return Math.exp(lo + (hi - lo) * rng());
}

// One contaminated meta-analysis. Returns studies as {logHR, se} on log scale.
// mu, tau are on the log-effect scale. eps = contamination fraction,
// shift = additive log-scale displacement of each contaminated study.
export function generateContaminated(rng, { mu, tau, k, eps = 0.2, shift = 1.5,
                                            seLo = 0.10, seHi = 0.40 }) {
  const studies = [];
  for (let i = 0; i < k; i++) {
    const se = drawSe(rng, seLo, seHi);
    const theta = mu + tau * randn(rng);
    let y = theta + se * randn(rng);
    const contaminated = rng() < eps;
    if (contaminated) {
      // push the outlier in a fixed direction (+shift) so contamination has a
      // consistent bias signature a robust estimator must resist.
      y += shift;
    }
    studies.push({ logHR: y, se, contaminated });
  }
  return studies;
}

// Convert log-scale {logHR, se} into the {hr, ci_lower, ci_upper, n} shape that
// AS-Logic's calculateMetaAnalysis consumes. The engine re-derives se as
// (log(ci_upper)-log(ci_lower))/3.92, so we encode se EXACTLY via a 95% CI.
export function toAsLogicTrials(studies) {
  return studies.map((s, i) => {
    const lo = Math.exp(s.logHR - 1.96 * s.se);
    const hi = Math.exp(s.logHR + 1.96 * s.se);
    return {
      id: "t" + i, name: "T" + i, year: 2024, device: "SAVR",
      n: 200, hr: Math.exp(s.logHR), ci_lower: lo, ci_upper: hi,
      selected: true, is_fibrosis: false,
    };
  });
}

export { makeRng };
