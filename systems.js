const $ = id => document.getElementById(id);
const countries = {
 KOR:{name:"대한민국",lat:37.5665,lon:126.9780},USA:{name:"미국",lat:38.9072,lon:-77.0369},
 CHN:{name:"중국",lat:39.9042,lon:116.4074},IND:{name:"인도",lat:28.6139,lon:77.2090},
 JPN:{name:"일본",lat:35.6762,lon:139.6503},DEU:{name:"독일",lat:52.5200,lon:13.4050},
 BRA:{name:"브라질",lat:-23.5505,lon:-46.6333},AUS:{name:"호주",lat:-33.8688,lon:151.2093},
 ZAF:{name:"남아프리카공화국",lat:-25.7461,lon:28.1881},NGA:{name:"나이지리아",lat:6.5244,lon:3.3792}
};
const fmt=n=>Number.isFinite(n)?new Intl.NumberFormat("ko-KR",{maximumFractionDigits:1}).format(n):"자료 없음";
const set=(id,value)=>$(id).textContent=value;
async function getWorldBank(code,indicator){
 const url=`https://api.worldbank.org/v2/country/${code}/indicator/${indicator}?format=json&per_page=70`;
 const response=await fetch(url,{headers:{Accept:"application/json"}});
 if(!response.ok)throw new Error("World Bank API HTTP "+response.status);
 const data=await response.json();
 if(!Array.isArray(data)||!Array.isArray(data[1]))return null;
 const row=data[1].find(x=>x.value!==null);
 return row?{value:Number(row.value),year:row.date}:null;
}
async function climateData(country,year){
 const url=new URL("https://archive-api.open-meteo.com/v1/archive");
 url.search=new URLSearchParams({latitude:country.lat,longitude:country.lon,start_date:"1991-01-01",end_date:"2024-12-31",daily:"temperature_2m_max,precipitation_sum",timezone:"UTC"}).toString();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
 let response;
 try{response=await fetch(url,{signal:controller.signal});}finally{clearTimeout(timeout);}
 if(!response.ok)throw new Error("기후 API HTTP "+response.status);
 const json=await response.json(),daily=json.daily;
 if(!daily||!Array.isArray(daily.time))throw new Error("기후 일별 자료가 없습니다.");
 const rows=daily.time.map((date,i)=>({date,year:Number(date.slice(0,4)),t:daily.temperature_2m_max?.[i],p:daily.precipitation_sum?.[i]}));
 const daysInYear=y=>Math.round((Date.UTC(y+1,0,1)-Date.UTC(y,0,1))/86400000);
 const target=rows.filter(x=>x.year===year),targetRain=target.filter(x=>Number.isFinite(x.p)),expected=daysInYear(year);
 if(targetRain.length<expected*.95)throw new Error(year+"년 강수 자료 완전성이 95% 미만입니다 ("+targetRain.length+"/"+expected+"일).");
 const annualTotal=y=>{
  const yr=rows.filter(x=>x.year===y),valid=yr.filter(x=>Number.isFinite(x.p));
  if(valid.length<daysInYear(y)*.95)return null;
  return valid.reduce((sum,x)=>sum+x.p,0);
 };
 const baseTotals=[];
 for(let y=1991;y<=2020;y++){const total=annualTotal(y);if(total!==null)baseTotals.push(total);}
 if(baseTotals.length<25)throw new Error("1991~2020 기준기간의 완전한 연간 강수 자료가 부족합니다.");
 const baseline=baseTotals.reduce((sum,x)=>sum+x,0)/baseTotals.length;
 const wetBase=rows.filter(x=>x.year>=1991&&x.year<=2020&&Number.isFinite(x.p)&&x.p>=1).map(x=>x.p).sort((a,b)=>a-b);
 if(!wetBase.length)throw new Error("기준기간의 유효 강수일이 없습니다.");
 const p95=wetBase[Math.max(0,Math.ceil(.95*wetBase.length)-1)];
 const precip=targetRain.reduce((sum,x)=>sum+x.p,0);
 let run=0,maxRun=0,previousDay=null;
 for(const x of target){
  const day=Date.parse(x.date+"T00:00:00Z");
  if(!Number.isFinite(x.p)||!Number.isFinite(day)){run=0;previousDay=null;continue;}
  if(previousDay!==null&&day-previousDay!==86400000)run=0;
  run=x.p<1?run+1:0;
  maxRun=Math.max(maxRun,run);
  previousDay=day;
 }
 const validHeat=target.filter(x=>Number.isFinite(x.t));
 if(validHeat.length<expected*.9)throw new Error(year+"년 최고기온 자료 완전성이 90% 미만입니다.");
 return {heat:validHeat.filter(x=>x.t>=35).length,precip,anom:(precip/baseline-1)*100,dry:maxRun,flood:targetRain.filter(x=>x.p>=1&&x.p>p95).length,p95,coverage:targetRain.length,expectedDays:expected,baselineYears:baseTotals.length};
}
async function load(){
 const code=$("sysCountry").value,year=Number($("sysYear").value),country=countries[code];
 $("loadSystems").disabled=true;set("systemsStatus","실제 자료 조회 중…");
 try{
  const results=await Promise.allSettled([
   climateData(country,year),
   getWorldBank(code,"SP.POP.TOTL"),
   getWorldBank(code,"NY.GDP.MKTP.CD"),
   getWorldBank(code,"NY.GDP.MKTP.KD.ZG"),
   getWorldBank(code,"SL.UEM.TOTL.ZS"),
   getWorldBank(code,"SM.POP.NETM")
  ]);
  if(results[0].status!=="fulfilled")throw results[0].reason;
  const climate=results[0].value;
  const [pop,gdp,growth,unemp,migration]=results.slice(1).map(r=>r.status==="fulfilled"?r.value:null);
  set("sysHeat",fmt(climate.heat)+"일");
  set("sysRain",fmt(climate.precip)+" mm");
  set("sysRainAnom",(climate.anom>=0?"+":"")+fmt(climate.anom)+"%");
  set("sysDry",fmt(climate.dry)+"일");
  set("sysFlood",fmt(climate.flood)+"일");
  set("sysPop",pop?fmt(pop.value)+"명 ("+pop.year+")":"자료 없음");
  set("sysGdp",gdp?new Intl.NumberFormat("ko-KR",{notation:"compact",maximumFractionDigits:2}).format(gdp.value)+" US$ ("+gdp.year+")":"자료 없음");
  set("sysGrowth",growth?fmt(growth.value)+"% ("+growth.year+")":"자료 없음");
  set("sysUnemp",unemp?fmt(unemp.value)+"% ("+unemp.year+")":"자료 없음");
  set("sysNetMig",migration?fmt(migration.value)+"명 ("+migration.year+")":"자료 없음");
  const hazard=Math.min(100,climate.heat*1.4+Math.max(0,climate.dry-5)*.7+climate.flood*1.2+Math.max(0,climate.anom)*.15);
  set("sysInternal",fmt(hazard)+"/100 · 모형 지수");
  set("sysExternal",fmt(Math.min(100,hazard*.65+(migration&&migration.value<0?Math.min(30,Math.abs(migration.value)/1e6):0)))+"/100 · 모형 지수");
  const missing=results.slice(1).filter(r=>r.status!=="fulfilled").length;
  set("systemsStatus",country.name+" · 기후 "+year+"년 ("+climate.coverage+"/"+climate.expectedDays+"일, 기준 "+climate.baselineYears+"개 연도) · 경제 지표 "+(missing?"일부 조회 실패":"조회 완료"));
 }catch(error){console.error(error);set("systemsStatus","조회 실패: "+(error&&error.name==="AbortError"?"기후 자료 요청 시간 초과":error.message));}
 finally{$("loadSystems").disabled=false;}
}
$("loadSystems").addEventListener("click",load);
load();
