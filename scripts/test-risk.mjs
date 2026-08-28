// Exercises lib/risk.ts logic against the real aggregate, without a browser.
import { readFileSync } from "node:fs";

const agg = JSON.parse(readFileSync("data/delay-aggregate.json", "utf8"));
const airports = JSON.parse(readFileSync("data/airports.json", "utf8"));
const E = agg.edges, MIN = agg.meta.minSamples;

const tail = (rec, mins) => {
  const done = rec[0]; if (!done) return 0;
  let over = 0;
  for (let i = 3; i < rec.length; i++) {
    const b = i - 3, lo = b === 0 ? -Infinity : E[b - 1];
    if (lo >= mins) over += rec[i];
  }
  return over / done;
};
const disrupt = (r) => { const t = r[0]+r[1]+r[2]; return t ? (r[1]+r[2])/t : 0; };
const lookup = (o, c, h) => {
  const tries = [[`${o}|${c}|${h}`, agg.cells, MIN.cell, "cell"],
                 [`${o}|${c}`, agg.airportCarrier, MIN.airportCarrier, "airportCarrier"],
                 [o, agg.airport, MIN.airport, "airport"]];
  for (const [k, store, min, basis] of tries) {
    const r = store[k];
    if (r && r[0] + r[1] >= min) return { r, basis, n: r[0] + r[1] };
  }
  return null;
};

const hm = (h,m)=>h*60+m;
const ITIN = [
  { id:"nonstop", fare:412, legs:[{carrier:"UA",origin:"DCA",dest:"DEN",depMinutes:hm(8,5),arrMinutes:hm(10,15)}] },
  { id:"ord-tight", fare:189, legs:[
      {carrier:"UA",origin:"DCA",dest:"ORD",depMinutes:hm(17,40),arrMinutes:hm(18,55)},
      {carrier:"UA",origin:"ORD",dest:"DEN",depMinutes:hm(19,45),arrMinutes:hm(21,10)}]},
  { id:"clt-comfortable", fare:258, legs:[
      {carrier:"AA",origin:"DCA",dest:"CLT",depMinutes:hm(7,30),arrMinutes:hm(9,0)},
      {carrier:"AA",origin:"CLT",dest:"DEN",depMinutes:hm(10,50),arrMinutes:hm(12,40)}]},
  { id:"atl-evening", fare:231, legs:[
      {carrier:"DL",origin:"DCA",dest:"ATL",depMinutes:hm(18,20),arrMinutes:hm(20,15)},
      {carrier:"DL",origin:"ATL",dest:"DEN",depMinutes:hm(21,5),arrMinutes:hm(22,40)}]},
];
const COST = 450;

const results = ITIN.map(it => {
  let pFine = 1; const conns = [];
  for (let i = 0; i < it.legs.length - 1; i++) {
    const a = it.legs[i], b = it.legs[i+1];
    const mctInfo = airports[a.dest] ?? { mct: 35, mctApprox: true };
    let gapM = b.depMinutes - a.arrMinutes; if (gapM < 0) gapM += 1440;
    const slack = gapM - mctInfo.mct;
    const f = lookup(a.origin, a.carrier, Math.floor(a.depMinutes/60));
    const pMis = slack <= 0 ? 1 : (f ? tail(f.r, slack) : 0);
    const pCanc = f ? disrupt(f.r) : 0;
    conns.push({ apt:a.dest, gapM, mct:mctInfo.mct, slack, pMis, pCanc, basis:f?.basis??"none", n:f?.n??0 });
    pFine *= 1 - (pCanc + (1-pCanc)*pMis);
  }
  if (!conns.length) { const f = lookup(it.legs[0].origin, it.legs[0].carrier, Math.floor(it.legs[0].depMinutes/60)); if (f) pFine = 1 - disrupt(f.r); }
  const pD = 1 - pFine;
  return { ...it, conns, pD, expected: it.fare + pD*COST };
});

console.log("DCA -> DEN\n");
for (const r of results) {
  console.log(`${r.id}`);
  console.log(`   fare $${r.fare}   P(disruption) ${(r.pD*100).toFixed(1)}%   risk-adjusted $${r.expected.toFixed(0)}`);
  for (const c of r.conns)
    console.log(`   via ${c.apt}: ${c.gapM}m gap - ${c.mct}m MCT = ${c.slack}m slack -> ${(c.pMis*100).toFixed(1)}% misconnect  [${c.basis}, n=${c.n}]`);
  console.log();
}
const cheapest = [...results].sort((a,b)=>a.fare-b.fare)[0];
const best = [...results].sort((a,b)=>a.expected-b.expected)[0];
console.log("cheapest fare      :", cheapest.id, `$${cheapest.fare}`);
console.log("best once risk-adj :", best.id, `$${best.expected.toFixed(0)}`);
if (cheapest.id !== best.id) {
  const delta = cheapest.expected - best.expected;
  console.log(`\n>>> the $${cheapest.fare} option saves $${best.fare - cheapest.fare} up front`);
  console.log(`>>> but costs $${delta.toFixed(0)} MORE once you price the ${(cheapest.pD*100).toFixed(0)}% disruption risk`);
}
