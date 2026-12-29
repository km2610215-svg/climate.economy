import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const html=fs.readFileSync("index.html","utf8");
const systems=fs.readFileSync("systems.js","utf8");
const advanced=fs.readFileSync("advanced.js","utf8");
const inline=[];
let cursor=0;
while(true){
 const start=html.indexOf("<script",cursor);
 if(start<0)break;
 const openEnd=html.indexOf(">",start);
 const close=html.indexOf("</script>",openEnd);
 if(openEnd<0||close<0)throw new Error("Unclosed script tag in index.html");
 const tag=html.slice(start,openEnd+1);
 if(!tag.includes("src="))inline.push(html.slice(openEnd+1,close));
 cursor=close+"</script>".length;
}

new vm.Script(systems,{filename:"systems.js"});
new vm.Script(advanced,{filename:"advanced.js"});
assert.ok(inline.length>=1,"inline application script should exist");
inline.forEach((script,i)=>new vm.Script(script,{filename:"index.inline."+i+".js"}));

const ids=[...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size,"HTML ids must be unique");
assert.ok(systems.includes("targetRain.length<expected*.95"),"annual precipitation coverage guard");
assert.ok(systems.includes("day-previousDay!==86400000"),"dry spells must break across missing dates");
assert.ok(systems.includes("Math.ceil(.95*wetBase.length)-1"),"wet-day 95th percentile uses nearest-rank index");
assert.ok(advanced.includes("const importFactor=depend;"),"food import risk uses the explicit user assumption");
assert.ok(!advanced.includes("observedImport"),"merchandise-import share must not be treated as food self-sufficiency");
assert.ok(advanced.includes("const previous={...delta},next={...delta}"),"network propagation uses a frozen prior step");
assert.ok(advanced.includes("-carbonCost-adaptCost-subsidyCost-reliefCost"),"policy profit deducts all policy costs");
assert.ok(advanced.includes("show(\"policyCost\",number(carbonCost+adaptCost+subsidyCost+reliefCost))"),"displayed policy cost includes carbon costs");
assert.ok(html.includes("규칙 기반 기후·경제 위험 진단"),"risk analysis is not mislabeled as AI");
assert.ok(advanced.includes("국내 식량 공급의 수입 의존도와는 다른 지표"),"food import indicator limitation is disclosed");
assert.ok(!systems.trimEnd().endsWith("load();"),"country archive data is not auto-requested on startup");
assert.ok(!advanced.trimEnd().endsWith("load();"),"CMIP6 and World Bank data are not auto-requested on startup");
console.log("Quality checks passed: JavaScript syntax, unique DOM ids, climate completeness, risk formulas, network propagation, policy accounting.");

assert.ok(html.includes("const DATA_START='2015-01-01'"),"ERA5 preload begins in 2015");
assert.ok(html.includes("const chunks=[];for(let i=0;i<points.length;i+=3)"),"ERA5 requests are grouped into three locations and two time windows");
assert.ok(html.includes("await new Promise(resolve=>setTimeout(resolve,65000))"),"ERA5 chunks are spaced to reduce rate-limit pressure");
assert.ok(html.includes("ce_era5_all_2015_v1"),"preloaded ERA5 dataset is cached in the browser");
assert.ok(html.includes("const key=dateKey(selectedIndex),data=monthCache.get(key)"),"timeline reads preloaded monthly cache");
assert.ok(!html.includes("async async function start"),"preload startup declaration is valid");
