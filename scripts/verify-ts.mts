// Runs the ACTUAL lib/risk.ts against the aggregate, so the shipped code is what's verified.
import { compare } from "../lib/risk.js";
import { ITINERARIES } from "../lib/itineraries.js";

const { assessed, cheapest, best, cheapestIsATrap } = compare(ITINERARIES);

console.log("DCA -> DEN  (via lib/risk.ts)\n");
for (const a of assessed) {
  console.log(`${a.itineraryId}`);
  console.log(`   fare $${a.fare}  P(disruption) ${(a.pDisruption * 100).toFixed(1)}%  risk-adjusted $${a.expectedCost.toFixed(0)}  (premium $${a.riskPremium.toFixed(0)})`);
  for (const c of a.connections) {
    console.log(`   via ${c.airport}: ${c.connectionMinutes}m - ${c.mct}m MCT = ${c.slack}m slack -> ${(c.pMisconnect * 100).toFixed(1)}% misconnect [${c.basis}, n=${c.samples}]${c.mctApprox ? " (MCT approx)" : ""}`);
  }
  console.log();
}
console.log("cheapest fare      :", cheapest.itineraryId, `$${cheapest.fare}`);
console.log("best risk-adjusted :", best.itineraryId, `$${best.expectedCost.toFixed(0)}`);
console.log("cheapest is a trap :", cheapestIsATrap);
