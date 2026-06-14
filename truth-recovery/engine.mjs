// engine.mjs -- AS-Logic statistical engine, EXTRACTED VERBATIM from index.html
// (tTable, getTScore, normalCdf, calculateMetaAnalysis). Only change: trailing export.
// No estimator logic altered.

        const tTable = {
            1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 
            6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228,
            100: 1.984 // fallback for large N
        };

        function getTScore(df) {
            if (df <= 0) return 12.7; // Ultra conservative for 1 study
            if (df > 10) return 1.96;
            return tTable[df] || 2.0;
        }

        function normalCdf(x) {
            var t = 1 / (1 + .2316419 * x);
            var d = .3989423 * Math.exp(-x * x / 2);
            var p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
            return p;
        }

        function calculateMetaAnalysis(subsetTrials) {
            if (!subsetTrials || subsetTrials.length === 0) return null;
            const k = subsetTrials.length;

            // 1. Calculate Log HR and Variance per study
            let sumWi = 0, sumWiYi = 0, sumWiYi2 = 0, sumWi2 = 0;

            subsetTrials.forEach(t => {
                // If using raw counts, we would add 0.5 correction here.
                // Since using adjusted HRs, we derive variance from CI.
                // Log transformation
                t.logHR = Math.log(t.hr);
                t.se = (Math.log(t.ci_upper) - Math.log(t.ci_lower)) / 3.92;
                t.variance = t.se * t.se;
                
                // Fixed Effect Weight (Inverse Variance)
                t.fe_weight = 1 / t.variance;
                
                sumWi += t.fe_weight;
                sumWiYi += t.fe_weight * t.logHR;
                sumWiYi2 += t.fe_weight * Math.pow(t.logHR, 2);
                sumWi2 += (t.fe_weight * t.fe_weight);
            });

            // 2. Heterogeneity (Q and I^2)
            const Q = subsetTrials.reduce((acc, t) => acc + t.fe_weight * Math.pow(t.logHR - (sumWiYi/sumWi), 2), 0);
            const df = k - 1;
            const I2 = k > 1 ? Math.max(0, (Q - df) / Q) * 100 : 0;

            // 3. Tau^2 (DerSimonian-Laird)
            let tau2 = 0;
            if (k > 1 && Q > df) {
                const c = sumWi - (sumWi2 / sumWi);
                tau2 = (Q - df) / c;
            }

            // 4. Random Effects Weights
            let sumWiStar = 0, sumWiStarYi = 0;
            subsetTrials.forEach(t => {
                t.re_weight = 1 / (t.variance + tau2);
                sumWiStar += t.re_weight;
                sumWiStarYi += t.re_weight * t.logHR;
            });
            
            // Normalize weights
            subsetTrials.forEach(t => t.final_weight_pct = (t.re_weight / sumWiStar) * 100);

            // 5. Pooled Point Estimate
            const pooledLogHR = sumWiStarYi / sumWiStar;
            
            // 6. HKSJ Standard Error Adjustment (Small Sample Correction)
            let finalSE = Math.sqrt(1 / sumWiStar); // Default standard RE SE
            
            if (k >= 2) {
                // Weighted variance of estimates
                const weightedVar = subsetTrials.reduce((acc, t) => {
                    return acc + t.re_weight * Math.pow(t.logHR - pooledLogHR, 2);
                }, 0);
                
                const hksjFactor = weightedVar / ((k - 1) * sumWiStar);
                const seHKSJ = Math.sqrt(hksjFactor);
                
                // Use the larger of the two to be conservative (Knapp-Hartung logic)
                finalSE = Math.max(finalSE, seHKSJ);
            }

            // 7. Confidence Intervals using T-distribution (Dynamic DF)
            // Use k-1 for the CI t-score
            const tScoreCI = getTScore(k - 1); 
            const pooledLower = Math.exp(pooledLogHR - tScoreCI * finalSE);
            const pooledUpper = Math.exp(pooledLogHR + tScoreCI * finalSE);
            const pooledHR = Math.exp(pooledLogHR);

            // 8. Prediction Interval (Dynamic)
            // PI incorporates Tau2 and uses t-distribution
            const sePred = Math.sqrt((finalSE*finalSE) + tau2);
            // Use k-2 for PI t-score (standard convention for PI), but if k=2, use k-1 or conservative
            const dfPI = Math.max(1, k - 2); 
            const tScorePI = getTScore(dfPI);
            
            const piLower = Math.exp(pooledLogHR - tScorePI * sePred); 
            const piUpper = Math.exp(pooledLogHR + tScorePI * sePred);

            // 9. P-Value (using T-dist)
            const tStat = Math.abs(pooledLogHR / finalSE);
            // Rough p-val approximation from T-stat if no library available
            // For UI purposes, we check significance against the CI
            const isSignificant = (pooledLower < 1.0 && pooledUpper < 1.0) || (pooledLower > 1.0 && pooledUpper > 1.0);
            
            return {
                pooledHR, pooledLower, pooledUpper, pooledLogHR,
                piLower, piUpper,
                I2, tau2, Q, df,
                subsetTrials,
                totalN: subsetTrials.reduce((sum, t) => sum + t.n, 0),
                isSignificant
            };
        }

export { calculateMetaAnalysis, getTScore, normalCdf };
