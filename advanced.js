const $ = id => document.getElementById(id);
const places = {
 KOR:{name:"대한민국",lat:37.5665,lon:126.9780},USA:{name:"미국",lat:38.9072,lon:-77.0369},
 CHN:{name:"중국",lat:39.9042,lon:116.4074},IND:{name:"인도",lat:28.6139,lon:77.2090},
 JPN:{name:"일본",lat:35.6762,lon:139.6503},DEU:{name:"독일",lat:52.5200,lon:13.4050},
 BRA:{name:"브라질",lat:-23.5505,lon:-46.6333},AUS:{name:"호주",lat:-33.8688,lon:151.2093},
 ZAF:{name:"남아프리카공화국",lat:-25.7461,lon:28.1881},NGA:{name:"나이지리아",lat:6.5244,lon:3.3792}
};
const state={stats:{},climate:null,foodRisk:30,supplyRisk:30,companyProfit:0,policyCost:0};
const number=n=>Number.isFinite(n)?new Intl.NumberFormat("ko-KR",{maximumFractionDigits:1}).format(n):"자료 없음";
const val=id=>Number($(id).value)||0;
const show=(id,v)=>$(id).textContent=v;
async function wb(code,indicator){
 const url=`https://api.worldbank.org/v2/country/${code}/indicator/${indicator}?format=json&per_page=70`;
 const response=await fetch(url);if(!response.ok)throw new Error("World Bank API "+response.status);
 const data=await response.json();if(!Array.isArray(data)||!Array.isArray(data[1]))return null;
 const row=data[1].find(x=>x.value!==null);return row?{value:Number(row.value),year:row.date}:null;
}
async function climate(place,model){
 const url=new URL("https://climate-api.open-meteo.com/v1/climate");
 url.search=new URLSearchParams({latitude:place.lat,longitude:place.lon,start_date:"1995-01-01",end_date:"2050-12-31",models:model,daily:"temperature_2m_mean,temperature_2m_max,precipitation_sum"}).toString();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
 let response;
 try{response=await fetch(url,{signal:controller.signal});}finally{clearTimeout(timeout);}
 if(!response.ok)throw new Error("CMIP6 API HTTP "+response.status);
 const data=await response.json();if(!data.daily?.time)throw new Error("CMIP6 일별 자료를 받지 못했습니다.");
 const d=data.daily,groups=new Map(),hasMax=Array.isArray(d.temperature_2m_max)&&d.temperature_2m_max.some(Number.isFinite);
 for(let i=0;i<d.time.length;i++){
  const year=Number(d.time[i].slice(0,4));
  if(!groups.has(year))groups.set(year,{days:0,t:[],hot:0,hotCount:0,rain:0,rainCount:0});
  const g=groups.get(year),t=d.temperature_2m_mean?.[i],mx=d.temperature_2m_max?.[i],p=d.precipitation_sum?.[i];
  g.days++;
  if(Number.isFinite(t))g.t.push(t);
  const heatValue=hasMax?mx:t;
  if(Number.isFinite(heatValue)){g.hotCount++;if(heatValue>=30)g.hot++;}
  if(Number.isFinite(p)){g.rain+=p;g.rainCount++;}
 }
 const period=(a,b)=>{
  const complete=[...groups.entries()].filter(([y,g])=>{
   if(y<a||y>b)return false;
   const expected=Math.round((Date.UTC(y+1,0,1)-Date.UTC(y,0,1))/86400000);
   return g.days>=expected*.9&&g.t.length>=expected*.9&&g.rainCount>=expected*.9&&g.hotCount>=expected*.9;
  }).map(([y,g])=>({year:y,temp:g.t.reduce((s,v)=>s+v,0)/g.t.length,hot:g.hot,rain:g.rain}));
  const years=complete.length;
  return {temp:years?complete.reduce((s,g)=>s+g.temp,0)/years:null,hot:years?complete.reduce((s,g)=>s+g.hot,0)/years:null,rain:years?complete.reduce((s,g)=>s+g.rain,0)/years:null,years};
 };
 const base=period(1995,2014),future=period(2031,2050);
 if(base.years<18||future.years<18||base.temp===null||future.temp===null||!base.rain)throw new Error("기준/미래기간의 완전한 연도 자료가 부족합니다 (기준 "+base.years+"년, 미래 "+future.years+"년).");
 return {base,future,deltaTemp:future.temp-base.temp,deltaRain:(future.rain/base.rain-1)*100,model,heatMetric:hasMax?"일 최고기온 30°C 초과일":"일평균기온 30°C 초과일 (최고기온 변수 미제공)"};
}

const networkCountries={KOR:{name:"대한민국",x:79,y:43,food:42,trade:72},USA:{name:"미국",x:19,y:29,food:18,trade:26},CHN:{name:"중국",x:69,y:38,food:28,trade:38},IND:{name:"인도",x:61,y:55,food:32,trade:24},JPN:{name:"일본",x:84,y:50,food:34,trade:37},DEU:{name:"독일",x:47,y:25,food:21,trade:88},BRA:{name:"브라질",x:31,y:72,food:15,trade:33},AUS:{name:"호주",x:88,y:78,food:19,trade:45},ZAF:{name:"남아공",x:50,y:79,food:36,trade:58},NGA:{name:"나이지리아",x:43,y:57,food:48,trade:31}};
const networkEdges=[["USA","CHN",.82],["CHN","KOR",.78],["CHN","JPN",.72],["KOR","JPN",.68],["DEU","USA",.62],["DEU","CHN",.66],["IND","CHN",.57],["BRA","CHN",.63],["AUS","CHN",.61],["ZAF","DEU",.42],["NGA","DEU",.35],["IND","DEU",.39],["USA","DEU",.54],["AUS","JPN",.48],["BRA","USA",.41]];
const ssp2100={"126":{mid:1.7,end:1.8,low:1.3,high:2.4},"245":{mid:2.0,end:2.7,low:2.1,high:3.5},"370":{mid:2.1,end:3.6,low:2.8,high:4.6},"585":{mid:2.4,end:4.4,low:3.3,high:5.7}};
function networkCalc(){
 const origin=$("networkOrigin").value,shock=val("networkShock")/100,base={},delta={};
 Object.entries(networkCountries).forEach(([k,v])=>{base[k]=Math.min(100,v.food*.34+v.trade*.18+18);delta[k]=0;});
 delta[origin]=shock*62;
 networkEdges.forEach(([a,b,w])=>{
  if(a===origin)delta[b]+=shock*w*(networkCountries[a].trade/100)*38;
  if(b===origin)delta[a]+=shock*w*(networkCountries[b].trade/100)*24;
 });
 for(let pass=0;pass<2;pass++){
  const previous={...delta},next={...delta};
  networkEdges.forEach(([a,b,w])=>{next[b]+=previous[a]*w*.075;next[a]+=previous[b]*w*.035;});
  Object.keys(next).forEach(k=>delta[k]=Math.min(100,next[k]));
 }
 const score={};Object.keys(base).forEach(k=>score[k]=Math.min(100,base[k]+delta[k]));
 const entries=Object.entries(score),spill=entries.filter(([k])=>k!==origin),mean=spill.reduce((s,x)=>s+x[1],0)/spill.length,high=spill.filter(x=>x[1]>=55).length,total=entries.reduce((s,x)=>s+x[1],0)/entries.length,W=760,H=260;
 const lines=networkEdges.map(([a,b,w])=>{const A=networkCountries[a],B=networkCountries[b];return '<line x1="'+A.x/100*W+'" y1="'+A.y/100*H+'" x2="'+B.x/100*W+'" y2="'+B.y/100*H+'" stroke="#6c9b9a" stroke-opacity="'+(.25+w*.45)+'" stroke-width="'+(1+w*2)+'"><title>'+A.name+' ↔ '+B.name+' · 가정 연결 가중치 '+w+'</title></line>';}).join("");
 const nodes=Object.entries(networkCountries).map(([k,v])=>{const s=score[k],r=7+s*.13,fill=s>=65?"#ff7474":s>=45?"#ffad69":"#68e0c0";return '<g><circle cx="'+v.x/100*W+'" cy="'+v.y/100*H+'" r="'+r+'" fill="'+fill+'" stroke="#e8f2f1" stroke-width="1.3"/><text x="'+v.x/100*W+'" y="'+(v.y/100*H-12)+'" text-anchor="middle" fill="#e8f2f1" font-size="12">'+v.name+'</text><text x="'+v.x/100*W+'" y="'+(v.y/100*H+4)+'" text-anchor="middle" fill="#071820" font-size="9" font-weight="700">'+Math.round(s)+'</text></g>';}).join("");
 $("networkGraph").innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="국가 간 가정 연결과 위험 점수" style="width:100%;height:auto;max-height:300px">'+lines+nodes+'</svg><div class="sub">원형 크기·색상은 위험 점수, 선 굵기는 가정 연결 가중치. 실제 양자간 무역액 기반 네트워크가 아니며, 각 단계는 이전 단계 점수로 동시에 계산합니다.</div>';
 show("networkDirect",number(score[origin])+"/100");show("networkSpillover",number(mean)+"/100");show("networkHigh",high+"개국");show("networkTotal",number(total)+"/100");show("networkStatus",networkCountries[origin].name+" 충격의 3단계 모형 파급효과");
}
function aiRiskAnalysis(){
 const c=state.climate,climateScore=c?Math.min(100,Math.max(0,Math.max(0,c.deltaTemp)*22+Math.max(0,c.deltaRain<0?-c.deltaRain:0)*.35+Math.max(0,c.future.hot-c.base.hot)*1.1)):35;
 const food=state.foodRisk||35,supply=state.supplyRisk||35,downtime=val("downtimeShare"),business=Math.min(100,downtime*1.25+val("energyShare")*.55+climateScore*.28),overall=Math.round(climateScore*.32+food*.28+supply*.24+business*.16);
 const drivers=[["기후 물리 위험",climateScore],["식량 안보 취약성",food],["공급망 집중·대체조달 취약성",supply],["기업 생산·에너지 노출",business]].sort((a,b)=>b[1]-a[1]),rec=[];
 if(climateScore>=45)rec.push("폭염·집중호우 조기경보와 핵심시설 기후적응 투자 확대");
 if(food>=40)rec.push("곡물 수입선 다변화, 비축·대체 작물 및 농업 관개 효율 강화");
 if(supply>=40)rec.push("핵심 원자재 공급국 다변화와 대체 공급업체 사전 인증");
 if(business>=35)rec.push("에너지 효율 개선, 비상 생산계획과 사업연속성 계획 수립");
 if(!rec.length)rec.push("현재 입력값 기준 위험은 상대적으로 낮음. 정기적인 데이터 갱신과 스트레스 테스트 유지");
 const band=overall>=70?"매우 높음":overall>=50?"높음":overall>=30?"보통":"낮음";
 show("aiOverall",overall+"/100 · "+band);show("aiClimate",number(climateScore)+"/100");show("aiFood",number(food)+"/100");show("aiSupply",number(supply)+"/100");show("aiBusiness",number(business)+"/100");
 $("aiDrivers").innerHTML=drivers.map(x=>'<div class="list-row"><b>'+x[0]+'</b><span>'+number(x[1])+'/100</span></div>').join("");
 $("aiRecommendations").innerHTML=rec.map((s,i)=>'<div class="list-row"><b>'+(i+1)+'. '+s+'</b></div>').join("");
 show("aiStatus",places[$("aiCountry").value].name+" · 규칙 기반 위험 진단 완료");
}
function interpolate(a,b,t){return a+(b-a)*t;}
function longHorizon(){
 const key=$("longSsp").value,p=ssp2100[key],adapt=val("longAdapt")/100,years=[2026,2030,2040,2050,2060,2080,2100];
 const values=years.map(y=>{let temp;if(y<=2040)temp=interpolate(1.47,1.5,(y-2026)/14);else if(y<=2050)temp=interpolate(1.5,p.mid,(y-2040)/10);else temp=interpolate(p.mid,p.end,(y-2050)/50);const risk=Math.min(100,Math.max(0,12+(temp-1.47)*19)*(1-adapt*.42));return {year:y,temp,risk};});
 const W=760,H=190,pad=35,maxT=5,pts=values.map(v=>(pad+(v.year-2026)/74*(W-2*pad))+","+(H-pad-v.temp/maxT*(H-2*pad))).join(" ");
 const circles=values.map(v=>{const x=pad+(v.year-2026)/74*(W-2*pad),y=H-pad-v.temp/maxT*(H-2*pad);return '<circle cx="'+x+'" cy="'+y+'" r="4" fill="#68e0c0"/><text x="'+x+'" y="'+(H-pad+17)+'" text-anchor="middle" fill="#91a9aa" font-size="11">'+v.year+'</text><text x="'+x+'" y="'+(y-9)+'" text-anchor="middle" fill="#e8f2f1" font-size="10">'+v.temp.toFixed(1)+'°</text>';}).join("");
 $("longHorizonChart").innerHTML='<svg viewBox="0 0 '+W+' '+(H+10)+'" role="img" aria-label="SSP별 전 지구 평균온난화 시나리오 곡선" style="width:100%;height:auto"><line x1="'+pad+'" y1="'+(H-pad)+'" x2="'+(W-pad)+'" y2="'+(H-pad)+'" stroke="#527078"/><polyline points="'+pts+'" fill="none" stroke="#68e0c0" stroke-width="3"/>'+circles+'<text x="'+pad+'" y="14" fill="#91a9aa" font-size="11">전 지구 평균온난화 (°C, 1850~1900 대비)</text></svg><div class="sub">2040·2050·2100 주변의 IPCC 평가 기간 중앙값을 연결한 개략 시나리오 곡선. 각 점의 연도별 독립 모델값이 아님.</div>';
 show("long2050",number(p.mid)+"°C");show("long2100",number(p.end)+"°C");show("longRange",p.low+"~"+p.high+"°C");show("longRisk",number(values[values.length-1].risk)+"/100");show("longAdaptValue",Math.round(adapt*100)+"%");
}
$("networkShock").addEventListener("input",()=>show("networkShockValue",val("networkShock")+"%"));
$("runNetwork").addEventListener("click",networkCalc);$("runAiRisk").addEventListener("click",aiRiskAnalysis);$("runLongHorizon").addEventListener("click",longHorizon);
$("longSsp").addEventListener("change",longHorizon);$("longAdapt").addEventListener("input",longHorizon);
networkCalc();longHorizon();

async function load(){
 const code=$("advCountry").value,place=places[code],model=$("advModel").value;
 $("loadAdvanced").disabled=true;show("advStatus","World Bank와 CMIP6 자료 조회 중…");
 try{
  const ids=["AG.YLD.CREL.KG","NV.AGR.TOTL.ZS","AG.PRD.FOOD.XD","TM.VAL.FOOD.ZS.UN","NE.TRD.GNFS.ZS"];
  const results=await Promise.allSettled([...ids.map(id=>wb(code,id)),climate(place,model)]);
  const keys=["yield","agShare","foodIndex","foodImport","trade"];
  keys.forEach((key,i)=>{const r=results[i],item=r.status==="fulfilled"?r.value:null;state.stats[key]=item;});
  const c=results[5];if(c.status!=="fulfilled")throw c.reason;state.climate=c.value;
  show("advYield",state.stats.yield?number(state.stats.yield.value)+" kg/ha ("+state.stats.yield.year+")":"자료 없음");
  show("advAgShare",state.stats.agShare?number(state.stats.agShare.value)+"% ("+state.stats.agShare.year+")":"자료 없음");
  show("advFoodIndex",state.stats.foodIndex?number(state.stats.foodIndex.value)+" ("+state.stats.foodIndex.year+")":"자료 없음");
  show("advFoodImport",state.stats.foodImport?number(state.stats.foodImport.value)+"% ("+state.stats.foodImport.year+")":"자료 없음");$("advFoodImport").title="식품 수입액이 전체 상품 수입액에서 차지하는 비율입니다. 국내 식량 공급의 수입 의존도와는 다른 지표이며, 위험 계산에는 사용자 입력 가정을 사용합니다.";
  show("advTrade",state.stats.trade?number(state.stats.trade.value)+"% ("+state.stats.trade.year+")":"자료 없음");
  $("advHeatBase").textContent=number(state.climate.base.hot);$("advHeatBase").title=state.climate.heatMetric;
  $("advHeatFuture").textContent=number(state.climate.future.hot);$("advHeatFuture").title=state.climate.heatMetric;
  show("advTempChange",(state.climate.deltaTemp>=0?"+":"")+number(state.climate.deltaTemp)+"°C");
  show("advRainChange",(state.climate.deltaRain>=0?"+":"")+number(state.climate.deltaRain)+"%");
  show("advStatus",place.name+" · "+model+" · 모델 "+state.climate.base.years+"/"+state.climate.future.years+"개 연도 집계 완료");
  calculateAll();
 }catch(e){console.error(e);show("advStatus","조회 실패: "+e.message);}
 finally{$("loadAdvanced").disabled=false;}
}
function calculateAll(){
 const c=state.climate;
 const heatDelta=c?Math.max(0,c.future.hot-c.base.hot):0;
 const rainStress=c?Math.max(0,-c.deltaRain):0;
 const climateStress=Math.min(100,heatDelta*1.2+rainStress*.35);
 const sensitivity=val("cropSensitivity")/100,depend=val("foodImportDependence")/100;
 
 const importFactor=depend;
 state.foodRisk=Math.min(100,climateStress*sensitivity+importFactor*35);
 show("foodRiskResult",number(state.foodRisk)+"/100");
 const revenue=Math.max(1,val("companyRevenue")),energy=val("energyShare")/100,downtime=val("downtimeShare")/100;
 const shock=Math.min(.8,downtime+climateStress/100*.12);
 const baselineMargin=.12,energyShock=energy*.25;
 state.companyProfit=revenue*(baselineMargin-shock-energyShock);
 show("companyResult","영업이익 "+number(state.companyProfit)+"백만 US$ · 모형");
 const concentration=val("supplierConcentration")/100,substitution=val("substitutionCapacity")/100;
 const trade=Math.min(1,(state.stats.trade?.value||100)/200);
 state.supplyRisk=Math.min(100,(climateStress*.45+concentration*45+trade*20)*(1-substitution*.7));
 show("supplyRiskResult",number(state.supplyRisk)+"/100");
 updateLabels();runPolicy();
}
function runPolicy(){
 const revenue=Math.max(1,val("companyRevenue")),energy=val("energyShare")/100,downtime=val("downtimeShare")/100;
 const tax=val("carbonTax"),adapt=val("adaptInvest")/100,subsidy=val("farmSupport")/100,relief=val("reliefSupport")/100;
 const climateStress=state.climate?Math.min(100,Math.max(0,state.climate.future.hot-state.climate.base.hot)*1.2+Math.max(0,-state.climate.deltaRain)*.35):20;
 const shock=Math.min(.8,downtime+climateStress/100*.12);
 const before=revenue*(.12-shock-energy*.25);
 const carbonCost=revenue*energy*(tax/200)*.35;
 const adaptCost=revenue*adapt,subsidyCost=revenue*subsidy*.3,reliefCost=revenue*shock*relief;
 const damageAfter=shock*(1-Math.min(.75,adapt*3+relief*.25));
 const after=revenue*(.12-damageAfter-energy*.25)-carbonCost-adaptCost-subsidyCost-reliefCost;
 const foodAfter=Math.max(0,state.foodRisk*(1-Math.min(.65,adapt*1.5+subsidy*.8)));
 const supplyAfter=Math.max(0,state.supplyRisk*(1-Math.min(.65,adapt*1.2+relief*.25)));
 show("policyProfitBefore",number(before));show("policyProfitAfter",number(after));
 show("policyFoodRisk",number(foodAfter)+"/100");show("policySupplyRisk",number(supplyAfter)+"/100");
 show("policyCost",number(carbonCost+adaptCost+subsidyCost+reliefCost));
 state.policyCost=carbonCost+adaptCost+subsidyCost+reliefCost;
}
function updateLabels(){
 [["cropSensitivity","cropSensitivityValue","%"],["foodImportDependence","foodImportValue","%"],["energyShare","energyShareValue","%"],["downtimeShare","downtimeValue","%"],["supplierConcentration","supplierValue","%"],["substitutionCapacity","substitutionValue","%"],["carbonTax","carbonTaxValue",""],["adaptInvest","adaptInvestValue","%"],["farmSupport","farmSupportValue","%"],["reliefSupport","reliefValue","%"]].forEach(([id,out,suffix])=>show(out,val(id)+suffix));
}
function reset(){
 const defaults={cropSensitivity:50,foodImportDependence:50,companyRevenue:100,energyShare:15,downtimeShare:5,supplierConcentration:60,substitutionCapacity:40,carbonTax:50,adaptInvest:5,farmSupport:10,reliefSupport:20};
 Object.entries(defaults).forEach(([id,v])=>$(id).value=v);calculateAll();
}
["cropSensitivity","foodImportDependence","companyRevenue","energyShare","downtimeShare","supplierConcentration","substitutionCapacity","carbonTax","adaptInvest","farmSupport","reliefSupport"].forEach(id=>$(id).addEventListener("input",calculateAll));
$("loadAdvanced").addEventListener("click",load);
$("runPolicy").addEventListener("click",runPolicy);
$("resetPolicy").addEventListener("click",reset);
load();
