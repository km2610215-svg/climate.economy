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
 const response=await fetch(url);
 if(!response.ok)throw new Error("기후 API HTTP "+response.status);
 const json=await response.json(),daily=json.daily;
 if(!daily||!daily.time)throw new Error("기후 일별 자료가 없습니다.");
 const rows=daily.time.map((date,i)=>({date,year:Number(date.slice(0,4)),t:daily.temperature_2m_max[i],p:daily.precipitation_sum[i]}));
 const target=rows.filter(x=>x.year===year&&Number.isFinite(x.p));
 const base=rows.filter(x=>x.year>=1991&&x.year<=2020&&Number.isFinite(x.p));
 if(!target.length||!base.length)throw new Error("선택 연도 또는 기준기간 자료가 부족합니다.");
 const annual=(arr,y)=>{const a=arr.filter(x=>x.year===y);return a.length?a.reduce((s,x)=>s+x.p,0):null;};
 const baseTotals=[];for(let y=1991;y<=2020;y++){const v=annual(base,y);if(v!==null)baseTotals.push(v);}
 const baseline=baseTotals.reduce((a,b)=>a+b,0)/baseTotals.length;
 const wetBase=base.filter(x=>x.p>0).map(x=>x.p).sort((a,b)=>a-b);
 const p95=wetBase[Math.floor(.95*(wetBase.length-1))]||0;
 const precip=target.reduce((s,x)=>s+x.p,0);
 let run=0,maxRun=0;for(const x of target){run=x.p<1?run+1:0;maxRun=Math.max(maxRun,run);}
 return {heat:target.filter(x=>Number.isFinite(x.t)&&x.t>=35).length,precip,anom:(precip/baseline-1)*100,dry:maxRun,flood:target.filter(x=>x.p>p95&&x.p>=1).length,p95};
}
async function load(){
 const code=$("sysCountry").value,year=Number($("sysYear").value),country=countries[code];
 $("loadSystems").disabled=true;set("systemsStatus","실제 자료 조회 중…");
 try{
  const [climate,pop,gdp,growth,unemp,migration]=await Promise.all([
   climateData(country,year),
   getWorldBank(code,"SP.POP.TOTL"),
   getWorldBank(code,"NY.GDP.MKTP.CD"),
   getWorldBank(code,"NY.GDP.MKTP.KD.ZG"),
   getWorldBank(code,"SL.UEM.TOTL.ZS"),
   getWorldBank(code,"SM.POP.NETM")
  ]);
  set("sysHeat",fmt(climate.heat)+"일");set("sysRain",fmt(climate.precip)+" mm");
  set("sysRainAnom",(climate.anom>=0?"+":"")+fmt(climate.anom)+"%");
  set("sysDry",fmt(climate.dry)+"일");set("sysFlood",fmt(climate.flood)+"일");
  set("sysPop",pop?fmt(pop.value)+"명 ("+pop.year+")":"자료 없음");
  set("sysGdp",gdp?new Intl.NumberFormat("ko-KR",{notation:"compact",maximumFractionDigits:2}).format(gdp.value)+" US$ ("+gdp.year+")":"자료 없음");
  set("sysGrowth",growth?fmt(growth.value)+"% ("+growth.year+")":"자료 없음");
  set("sysUnemp",unemp?fmt(unemp.value)+"% ("+unemp.year+")":"자료 없음");
  set("sysNetMig",migration?fmt(migration.value)+"명 ("+migration.year+")":"자료 없음");
  const hazard=Math.min(100,climate.heat*1.4+Math.max(0,climate.dry-5)*.7+climate.flood*1.2+Math.max(0,climate.anom)*.15);
  set("sysInternal",fmt(hazard)+"/100 · 모형 지수");
  set("sysExternal",fmt(Math.min(100,hazard*.65+(migration&&migration.value<0?Math.min(30,Math.abs(migration.value)/1e6):0)))+"/100 · 모형 지수");
  set("systemsStatus",country.name+" · 기후 "+year+"년 / 경제·인구 지표별 최신 공표값");
 }catch(error){console.error(error);set("systemsStatus","조회 실패: "+error.message);}
 finally{$("loadSystems").disabled=false;}
}
$("loadSystems").addEventListener("click",load);
load();
