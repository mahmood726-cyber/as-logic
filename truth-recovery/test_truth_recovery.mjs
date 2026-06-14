// Truth-recovery assertions for AS-Logic's calculateMetaAnalysis.
// Run: node truth-recovery/test_truth_recovery.mjs
//
// These tests verify what AS-Logic's estimator ACTUALLY is, as measured against
// the seeded known-truth outlier-contaminated DGP. The honest finding: it is
// standard DerSimonian-Laird RE + HKSJ, with NO outlier guard -- its point
// estimate is dragged by outliers exactly like plain DL, unlike a true robust
// (Tukey-bisquare) estimator. We assert that measured reality, not a hoped-for
// robustness it does not have.

import { run } from "./harness.mjs";
import { calculateMetaAnalysis } from "./engine.mjs";

let pass = 0, fail = 0;
function ok(name, cond, detail = "") {
  if (cond) { pass++; console.log("  PASS " + name + (detail ? "  (" + detail + ")" : "")); }
  else { fail++; console.log("  FAIL " + name + (detail ? "  (" + detail + ")" : "")); }
}

// 1. Engine loads and produces a finite pooled estimate on clean data.
const clean = calculateMetaAnalysis([
  { hr: 0.50, ci_lower: 0.35, ci_upper: 0.71, n: 901 },
  { hr: 0.46, ci_lower: 0.23, ci_upper: 0.90, n: 157 },
  { hr: 0.35, ci_lower: 0.16, ci_upper: 0.76, n: 145 },
]);
ok("engine returns finite pooledHR", Number.isFinite(clean.pooledHR), "pooledHR=" + clean.pooledHR.toFixed(4));

// 2. On clean data (no contamination), DL recovers the truth (~unbiased).
const r0 = run({ eps: 0.0, seed: 101 });
ok("unbiased on clean data", Math.abs(r0.asLogic_bias) < 0.02, "bias=" + r0.asLogic_bias.toFixed(4));

// 3. AS-Logic point estimator IS plain DerSimonian-Laird (no robust guard):
//    its bias equals DL's bias EXACTLY under contamination.
const r2 = run({ eps: 0.2, seed: 202 });
ok("AS-Logic point estimate equals plain DL (no outlier guard)",
   r2.asLogic_equals_dl === true,
   "asBias=" + r2.asLogic_bias.toFixed(4) + " dlBias=" + r2.dl_bias.toFixed(4));

// 4. Under outliers, AS-Logic is NOT outlier-robust: a Tukey-bisquare estimator
//    achieves materially lower bias than AS-Logic on the SAME data.
ok("Tukey-bisquare beats AS-Logic under outliers (AS-Logic not outlier-robust)",
   Math.abs(r2.tukey_bias) < Math.abs(r2.asLogic_bias) - 0.03,
   "tukeyBias=" + r2.tukey_bias.toFixed(4) + " vs asBias=" + r2.asLogic_bias.toFixed(4));

// 5. The robustness AS-Logic DOES have is HKSJ small-sample SE: its CI keeps
//    near-nominal coverage of the true mu even with k small + heterogeneity.
ok("HKSJ CI coverage of truth stays near nominal",
   r2.asLogic_hksj_coverage_of_truth >= 0.90,
   "coverage=" + r2.asLogic_hksj_coverage_of_truth.toFixed(3));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
