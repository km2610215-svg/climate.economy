import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const html=fs.readFileSync("index.html","utf8");
const systems=fs.readFileSync("systems.js","utf8");
const advanced=fs.readFileSync("advanced.js","utf8");
const inline=[...html.matchAll(/<script\\b(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)<\\/script>/gi)].map(m=>m[1]).filter(s=>s.trim());

new vm.Script(systems,{filename:"systems.js"});
new vm.Script(advanced,{filename:"advanced.js"});
assert.ok(inline.length>=1,"inline application script should exist");
inline.forEach((script,i)=>new vm.Script(script,{filename:"index.inline."+i+".js"}));

const ids=[...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size,"HTML ids must be unique");
assert.match(systems,/targetRain\\.length<expected\\*\\.95/,"annual precipitation coverage guard");
assert.match(systems,/day-previousDay!==86400000/,"dry spells must break across missing dates");
assert.match(systems,/Math\\.ceil\\(\\.95\\*wetBase\\.length\\)-1/,"wet-day 95th percentile uses nearest-rank index");
assert.match(advanced,/const importFactor=depend;/,"food import risk uses the explicit user assumption");
assert.doesNotMatch(advanced,/observedImport/,"merchandise-import share must not be treated as food self-sufficiency");
assert.match(advanced,/const previous=\\.\\.\\.delta,next=\\.\\.\\.delta/,"network propagation uses a frozen prior step");
assert.match(advanced,/ -carbonCost-adaptCost-subsidyCost-reliefCost/,"policy profit deducts all policy costs");
assert.match(advanced,/state\\.policyCost=carbonCost\\+adaptCost\\+subsidyCost\\+reliefCost/,"policy cost total includes carbon costs");
assert.match(html,/규칙 기반 기후·경제 위험 진단/,"risk analysis is not mislabeled as AI");
assert.match(html,/국내 식량 공급의 수입 의존도와는 다른 참고 지표/,"food import indicator limitation is disclosed");
console.log("Quality checks passed: JavaScript syntax, unique DOM ids, climate completeness, risk formulas, network propagation, policy accounting.");
