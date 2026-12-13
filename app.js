
"use strict";

const NBA_API = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";
const ESPN_API = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const ESPN_WEB_API = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba";
const PHT = "Asia/Manila";
const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));

function dateInZone(date, zone) {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
  const values = {};
  parts.forEach(part => { if (part.type !== "literal") values[part.type] = part.value; });
  return values.year + "-" + values.month + "-" + values.day;
}
function shiftDate(key, amount) {
  const date = new Date(key + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0,10);
}
function formatDate(key) {
  return new Date(key + "T12:00:00Z").toLocaleDateString("en-PH",{timeZone:"UTC",month:"long",day:"numeric",year:"numeric"});
}
function formatTime(value) {
  return new Date(value).toLocaleTimeString("en-PH",{timeZone:PHT,hour:"numeric",minute:"2-digit"});
}
function getPHTDate(value) { return dateInZone(new Date(value),PHT); }
function currentSeason() {
  const parts = new Intl.DateTimeFormat("en-US",{timeZone:PHT,year:"numeric",month:"numeric"}).formatToParts(new Date());
  const year = Number(parts.find(x=>x.type==="year").value);
  const month = Number(parts.find(x=>x.type==="month").value);
  // ESPN labels NBA seasons by the ending year (e.g. 2027 = 2026–27).
  return month >= 7 ? year + 1 : year;
}
async function getJSON(url) {
  const response = await fetch(url,{cache:"no-store"});
  if (!response.ok) throw new Error("Data provider returned HTTP " + response.status);
  return response.json();
}

// Navigation: one delegated listener handles sidebar, hero and quick-access links.
function setupNavigation() {
  const pages = ["home","picks","props","parlay","matchups","tracker","research"];
  const labels = {home:"OVERVIEW",picks:"TODAY'S PICKS",props:"PLAYER PROPS",parlay:"PARLAY BUILDER",matchups:"MATCHUPS",tracker:"PICK TRACKER",research:"HIT RATE RESEARCH"};
  function showPage(name) {
    if (!pages.includes(name)) return;
    $$(".page,.page-section").forEach(page=>page.classList.remove("active"));
    const target = document.getElementById(name) || $('[data-page-content="' + name + '"]');
    if (target) target.classList.add("active");
    $$("#nav .nav-link,#nav .nav-item").forEach(item=>item.classList.toggle("active",item.dataset.page===name || item.dataset.target===name));
    const heading=$("#heading"), crumb=$("#crumb");
    if (heading) heading.textContent=labels[name];
    if (crumb) crumb.textContent=labels[name];
    if (name==="tracker") renderHistory();
    if (name==="parlay") renderSlip();
  }
  document.addEventListener("click",event=>{
    const control=event.target.closest(".nav-link,.nav-item,[data-go],[data-page],[data-target]");
    if (!control) return;
    const name=control.dataset.page || control.dataset.go || control.dataset.target || control.getAttribute("href")?.replace(/^#/,"");
    if (!pages.includes(name)) return;
    event.preventDefault();
    showPage(name);
  });
}

// Schedule, always filtered by the selected Philippine calendar date.
let selectedDate = dateInZone(new Date(),PHT);
let scheduleRequest = 0;
let scheduleCache = [];
let scheduleTimer = null;

function getTeams(event) {
  const competitors=event.competitions?.[0]?.competitors || [];
  return {home:competitors.find(team=>team.homeAway==="home"),away:competitors.find(team=>team.homeAway==="away")};
}
function getGameStatus(event) {
  const type=event.status?.type;
  if (type?.completed) return "FINAL";
  if (type?.state==="in") return "LIVE";
  return "UPCOMING";
}
function createGameCard(event) {
  const pair=getTeams(event);
  if (!pair.home || !pair.away) return "";
  const status=getGameStatus(event);
  const home=pair.home, away=pair.away;
  const homeTeam=home.team || {}, awayTeam=away.team || {};
  const gameDate=getPHTDate(event.date);
  const homeScore=home.score ?? "—", awayScore=away.score ?? "—";
  const venue=event.competitions?.[0]?.venue?.fullName || "Venue not listed";
  const stateText=status==="LIVE" ? (event.status?.displayClock ? event.status.displayClock + " · " : "") + (event.status?.period ? "Q" + event.status.period : "LIVE") : status;
  return '<article class="cp-game-card">' +
    '<div class="cp-game-top"><span>' + (gameDate===dateInZone(new Date(),PHT) ? "TODAY · PHT" : escapeHTML(formatDate(gameDate))) + '</span><span class="cp-status ' + status.toLowerCase() + '">' + stateText + '</span></div>' +
    '<div class="cp-team-row"><div class="cp-team-info">' + (homeTeam.logo ? '<img src="' + escapeHTML(homeTeam.logo) + '" alt="" class="cp-team-logo" loading="lazy" onerror="this.hidden=true">' : '') + '<div><strong>' + escapeHTML(homeTeam.abbreviation || homeTeam.shortDisplayName || "HOME") + '</strong><small>' + escapeHTML(homeTeam.displayName || homeTeam.name || "") + '</small></div></div><strong class="cp-score">' + escapeHTML(homeScore) + '</strong></div>' +
    '<div class="cp-team-row"><div class="cp-team-info">' + (awayTeam.logo ? '<img src="' + escapeHTML(awayTeam.logo) + '" alt="" class="cp-team-logo" loading="lazy" onerror="this.hidden=true">' : '') + '<div><strong>' + escapeHTML(awayTeam.abbreviation || awayTeam.shortDisplayName || "AWAY") + '</strong><small>' + escapeHTML(awayTeam.displayName || awayTeam.name || "") + '</small></div></div><strong class="cp-score">' + escapeHTML(awayScore) + '</strong></div>' +
    '<div class="cp-game-bottom"><span>' + escapeHTML(formatTime(event.date)) + ' PHT</span><span>' + escapeHTML(venue) + '</span></div></article>';
}
function addScheduleStyles() {
  if ($("#cp-schedule-styles")) return;
  const style=document.createElement("style");
  style.id="cp-schedule-styles";
  style.textContent=
    '.cp-date-control{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;margin:0 0 8px;padding:5px 7px;background:#11151b;border:1px solid #292f39;border-radius:7px}' +
    '.cp-date-control label{display:flex;align-items:center;gap:6px;color:#aeb6c2;font-size:10px;font-weight:800;letter-spacing:.5px}' +
    '.cp-date-input{background:#0b0f13;color:#f4f6f8;border:1px solid #394452;border-radius:4px;padding:6px 8px;font:600 12px Inter,Arial,sans-serif;color-scheme:dark;max-width:145px}' +
    '.cp-date-step,.cp-date-search{background:#202833;color:#f4f6f8;border:1px solid #394452;border-radius:4px;padding:4px 7px;cursor:pointer;font-weight:800}' +
    '.cp-date-step{font-size:13px;line-height:1}.cp-date-search{font-size:10px;letter-spacing:.4px}' +
    '.cp-date-step:hover,.cp-date-search:hover{border-color:#f28a35;color:#ffad65}' +
    '.cp-game-card{padding:10px 12px!important;margin-bottom:8px!important;border-radius:9px!important}' +
    '.cp-game-top,.cp-game-bottom{font-size:11px!important;margin-bottom:7px!important;gap:6px!important}' +
    '.cp-team-row{padding:5px 0!important;gap:8px!important}' +
    '.cp-team-info{gap:8px!important}.cp-team-info strong{font-size:13px}.cp-team-info small{font-size:11px!important}' +
    '.cp-team-logo{width:25px!important;height:25px!important}.cp-score{font-size:16px!important}' +
    '.cp-status{font-size:10px!important;padding:3px 6px!important}.cp-game-bottom{padding-top:7px!important;margin-top:5px!important}' +
    '.cp-loading,.cp-empty,.cp-error{padding:14px!important;font-size:10px}.cp-error{color:#ff8d75}' +
    '@media(max-width:520px){.cp-date-control{width:100%}.cp-date-control label{flex:1;justify-content:space-between}.cp-date-input{flex:1;max-width:none;min-width:0}.cp-game-bottom span:last-child{max-width:48%;text-align:right}}';
  document.head.appendChild(style);
}
function ensureScheduleAreas() {
  const homePanel=$("#home .content-grid .panel:last-child");
  let home=$("#home-games");
  if (!home && homePanel) { home=document.createElement("div");home.id="home-games";homePanel.appendChild(home); }
  let matchups=$("#matchup-games");
  const matchupPage=$("#matchups");
  if (!matchups && matchupPage) { matchups=document.createElement("div");matchups.id="matchup-games";matchupPage.appendChild(matchups); }
  let picks=$("#picks-games");
  const picksPage=$("#picks");
  if (!picks && picksPage) {
    const panel=document.createElement("article");panel.className="panel cp-extra";
    panel.innerHTML='<div class="panel-head"><div><small>NBA SLATE · PHILIPPINE TIME</small><h3>Selected date games</h3></div><span class="tiny-tag">ESPN</span></div><div id="picks-games"></div>';
    picksPage.prepend(panel);picks=$("#picks-games");
  }
  return {home,matchups,picks};
}
function dateControlHTML() {
  return '<div class="cp-date-control"><button type="button" class="cp-date-step" data-cp-date-step="-1" aria-label="Previous day">‹</button><label>GAMES DATE <input type="date" class="cp-date-input" value="' + selectedDate + '"></label><button type="button" class="cp-date-step" data-cp-date-step="1" aria-label="Next day">›</button><button type="button" class="cp-date-search">SEARCH</button></div>';
}
function ensureDateControls() {
  const areas=ensureScheduleAreas();
  [{area:areas.home,id:"cp-date-home"},{area:areas.picks,id:"cp-date-picks"},{area:areas.matchups,id:"cp-date-matchups"}].forEach(item=>{
    if (!item.area || $("#"+item.id)) return;
    const control=document.createElement("div");control.id=item.id;control.innerHTML=dateControlHTML();
    item.area.parentNode.insertBefore(control,item.area);
  });
  $$$(".cp-date-input").forEach(input=>input.value=selectedDate);
}
async function fetchGamesForDate(dateKey) {
  const keys=[shiftDate(dateKey,-1),dateKey,shiftDate(dateKey,1)];
  const settled=await Promise.allSettled(keys.map(async key=>{
    const data=await getJSON(NBA_API+"?dates="+key.replaceAll("-","")+"&limit=100");
    return data.events || [];
  }));
  const failed=settled.filter(result=>result.status==="rejected");
  if(failed.length) {
    console.warn("CourtPicks schedule: one or more adjacent-date requests failed.",failed.map(result=>result.reason));
    throw new Error("ESPN returned an incomplete schedule response. Refusing to display a potentially incomplete game slate.");
  }
  const results=settled.flatMap(result=>result.value);
  if(!results.length) throw new Error("ESPN returned no schedule data.");
  const unique=new Map();
  results.flat().forEach(event=>{
    if (event.id && event.date && getPHTDate(event.date)===dateKey) unique.set(event.id,event);
  });
  return [...unique.values()].sort((a,b)=>new Date(a.date)-new Date(b.date));
}
function renderSchedule(events,dateKey) {
  const areas=ensureScheduleAreas();
  const html=events.length ? events.map(createGameCard).join("") : '<div class="cp-empty">No NBA games scheduled for ' + escapeHTML(formatDate(dateKey)) + ' (PHT). If this looks incorrect, refresh the schedule and try again.</div>';
  [areas.home,areas.matchups,areas.picks].filter(Boolean).forEach(area=>area.innerHTML=html);
  const date=$("#date");if(date)date.textContent=formatDate(dateKey)+" PHT";
  const count=events.length;
  const metric=$("#home .metric-grid .metric:nth-child(2)");
  if(metric){const value=$("b",metric),note=$("span",metric);if(value)value.textContent=String(count);if(note)note.textContent="Games on the selected PHT date";}
  ["#games-today","#gamesToday","#today-games-count","[data-games-count]"].forEach(selector=>$$(selector).forEach(el=>el.textContent=String(count)));
  const badge=$(".sidebar-note strong");if(badge)badge.textContent="SCHEDULE CONNECTED";
  const note=$(".sidebar-note p");if(note)note.textContent="NBA schedule and tip-off times are displayed in Philippine Time (Asia/Manila).";
  $$(".section-title .status").forEach(el=>{if (/SCHEDULE|AWAITING|OFFLINE|CONNECTED/.test(el.textContent))el.textContent="PHT SCHEDULE";});
}
async function loadSelectedDate() {
  ensureDateControls();
  const request=++scheduleRequest;
  const areas=ensureScheduleAreas();
  const loading='<div class="cp-loading">Loading '+escapeHTML(formatDate(selectedDate))+' games (PHT)…</div>';
  [areas.home,areas.matchups,areas.picks].filter(Boolean).forEach(area=>area.innerHTML=loading);
  try {
    const events=await fetchGamesForDate(selectedDate);
    if(request!==scheduleRequest)return;
    scheduleCache=events;
    renderSchedule(events,selectedDate);
  } catch(error) {
    if(request!==scheduleRequest)return;
    console.error("CourtPicks schedule:",error);
    const message='<div class="cp-error">Schedule feed is temporarily unavailable. Please try again. No games or picks were fabricated.</div>';
    [areas.home,areas.matchups,areas.picks].filter(Boolean).forEach(area=>area.innerHTML=message);
    const badge=$(".sidebar-note strong");if(badge)badge.textContent="SCHEDULE FEED UNAVAILABLE";
  }
}
function setScheduleDate(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return;
  const parsed=new Date(value+"T12:00:00Z");
  if(!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==value)return;
  selectedDate=value;
  $$(".cp-date-input").forEach(input=>input.value=value);
  renderBestPicks();
  renderAutoTrends();
  loadSelectedDate();
}

// Player and game-log research.
let teams=[];
let rosterPlayers=[];
let selectedPlayer=null;
let playerLogs=[];
let analyzedPick=null;
function readStorage(key,fallback) {
  try { const value=JSON.parse(localStorage.getItem(key));return value===null?fallback:value; } catch { return fallback; }
}
let slip=readStorage("courtpicks_slip",[]);
let history=readStorage("courtpicks_history",[]);
if(!Array.isArray(slip))slip=[];
if(!Array.isArray(history))history=[];
let bestPicks=readStorage("courtpicks_best_picks",[]);
if(!Array.isArray(bestPicks))bestPicks=[];
function saveResearch() {
  try {localStorage.setItem("courtpicks_slip",JSON.stringify(slip));localStorage.setItem("courtpicks_history",JSON.stringify(history));}
  catch(error){console.warn("CourtPicks local storage unavailable:",error);}
}
function saveBestPick(pick) {
  const entry={...pick,id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7),slateDate:selectedDate};
  bestPicks=[entry,...bestPicks.filter(item=>!(item.player===entry.player&&item.market===entry.market&&item.line===entry.line&&item.slateDate===entry.slateDate))].slice(0,80);
  try{localStorage.setItem("courtpicks_best_picks",JSON.stringify(bestPicks));}catch(error){console.warn("CourtPicks best picks storage:",error);}
  renderBestPicks();
}
function renderBestPicks() {
  const area=$("#cp-best-picks");if(!area)return;
  const ranked=bestPicks.filter(item=>item.slateDate===selectedDate&&Number(item.sample)>=5&&Math.max(Number(item.hitRate)||0,Number(item.underRate)||0)>=55)
    .map(item=>({...item,lean:(Number(item.hitRate)||0)>=(Number(item.underRate)||0)?"OVER":"UNDER",rate:Math.max(Number(item.hitRate)||0,Number(item.underRate)||0)}))
    .sort((a,b)=>(b.rate-50)*Math.sqrt(b.sample)-(a.rate-50)*Math.sqrt(a.sample));
  area.innerHTML=ranked.length?ranked.slice(0,12).map((item,index)=>'<div class="cp-best-row"><div class="cp-best-rank">#'+(index+1)+'</div><div class="cp-best-main"><b>'+escapeHTML(item.player)+'</b><small>'+escapeHTML(item.market)+' '+escapeHTML(item.line)+' · '+escapeHTML(item.sample)+' games · Avg '+escapeHTML(item.average)+' / Median '+escapeHTML(item.median)+'</small></div><div class="cp-best-signal '+item.lean.toLowerCase()+'"><b>'+item.lean+'</b><strong>'+item.rate.toFixed(1)+'%</strong></div></div>').join(""):'<div class="cp-hint">No qualifying research is saved for '+escapeHTML(formatDate(selectedDate))+' PHT. Analyze a player prop in Player Props to add historical trends. Results require at least 5 games and a 55% hit rate.</div>';
}

let autoTrendCache={};
let autoTrendBusy=false;
function collectTeamLeaders(payload) {
  const found=new Map();
  function athleteId(athlete) {
    if(!athlete)return null;
    if(typeof athlete==="string") {
      const match=athlete.match(/\/athletes\/(\d+)/i);
      return match?match[1]:null;
    }
    if(typeof athlete!=="object")return null;
    if(athlete.id)return String(athlete.id);
    const ref=athlete.$ref||athlete.ref;
    if(typeof ref==="string") {
      const match=ref.match(/\/athletes\/(\d+)/i);
      if(match)return match[1];
    }
    return null;
  }
  function walk(value,category="") {
    if(!value||typeof value!=="object")return;
    if(Array.isArray(value)){value.forEach(item=>walk(item,category));return;}
    const nextCategory=value.displayName||value.name||value.abbreviation||category;
    const id=athleteId(value.athlete);
    if(id) {
      const athlete=value.athlete;
      const name=typeof athlete==="object"?(athlete.displayName||athlete.fullName||athlete.name):null;
      if(!found.has(id))found.set(id,{id,name:name||null,category:nextCategory||"Team leader"});
    }
    Object.values(value).forEach(child=>walk(child,nextCategory));
  }
  walk(payload);
  return [...found.values()].slice(0,8);
}
async function runPool(items,limit,worker) {
  const results=new Array(items.length);let cursor=0;
  const runners=Array.from({length:Math.min(limit,items.length)},async()=>{
    while(cursor<items.length) {
      const index=cursor++;
      try{results[index]=await worker(items[index],index);}catch(error){results[index]=null;}
    }
  });
  await Promise.all(runners);
  return results;
}
function renderAutoTrends() {
  const area=$("#cp-auto-trends");if(!area)return;
  const cached=autoTrendCache[selectedDate];
  if(!cached) {
    area.innerHTML='<p class="cp-hint">Select <b>SCAN PLAYER TRENDS</b> to review statistical leaders from the selected PHT game date. CourtPicks never invents sportsbook lines.</p>';
    return;
  }
  if(cached.loading) {area.innerHTML='<p class="cp-hint">'+escapeHTML(cached.message||"Scanning ESPN player data…")+'</p>';return;}
  if(cached.error) { area.innerHTML='<p class="cp-error">' + escapeHTML(cached.error) + '</p>'; return; }
  const rows=(cached.rows||[]).slice(0,12);
  area.innerHTML=rows.length?rows.map((item,index)=>{
    const trend=item.delta>0.25?"UP":item.delta< -0.25?"DOWN":"STEADY";
    const cls=trend==="UP"?"over":trend==="DOWN"?"under":"";
    const delta=(item.delta>0?"+":"")+item.delta.toFixed(1);
    return '<div class="cp-best-row"><div class="cp-best-rank">#'+(index+1)+'</div><div class="cp-best-main"><b>'+escapeHTML(item.player)+' · '+escapeHTML(item.marketLabel)+'</b><small>Last 5 avg '+item.recent.toFixed(1)+' · Previous 5 avg '+item.previous.toFixed(1)+' · '+escapeHTML(item.team)+'</small></div><div class="cp-best-signal '+cls+'"><b>'+trend+'</b><strong>'+delta+'</strong></div></div>';
  }).join(""):'<p class="cp-hint">No readable recent player statistics were found for the teams on this date. Try again later.</p>';
  if(rows.length)area.insertAdjacentHTML("beforeend",'<p class="cp-hint">ESPN game logs · '+escapeHTML(cached.playerCount)+' players checked · Updated '+new Date(cached.updated).toLocaleTimeString("en-PH",{hour:"numeric",minute:"2-digit"})+'. Trend compares the last 5 appearances with the previous 5. It is not a sportsbook line or a guaranteed pick.</p>');
}
async function scanSlateTrends() {
  if(autoTrendBusy)return;
  const area=$("#cp-auto-trends"),button=$("#cp-scan-trends");
  if(!area||!button)return;
  const scanDate=selectedDate;
  autoTrendBusy=true;button.disabled=true;button.textContent="SCANNING…";
  autoTrendCache[scanDate]={loading:true,message:"Refreshing the selected PHT game schedule…"};
  renderAutoTrends();
  try {
    const freshEvents=await fetchGamesForDate(scanDate);
    if(scanDate===selectedDate)scheduleCache=freshEvents;
    const events=freshEvents.filter(event=>getPHTDate(event.date)===scanDate);
    if(!events.length) {
      autoTrendCache[scanDate]={loading:false,rows:[],playerCount:0,updated:new Date().toISOString()};
      area.innerHTML='<p class="cp-hint">No NBA games were found for '+escapeHTML(formatDate(scanDate))+' PHT. Select another date.</p>';
      return;
    }
    autoTrendCache[scanDate]={loading:true,message:"Loading team leaders for "+events.length+" scheduled games…"};
    renderAutoTrends();
    const teamMap=new Map();
    events.forEach(event=>{
      const pair=getTeams(event);
      [pair.home,pair.away].filter(Boolean).forEach(entry=>{
        const team=entry.team||{};
        if(team.id)teamMap.set(String(team.id),team.displayName||team.name||team.abbreviation||"NBA team");
      });
    });
    const leadersByTeam=await runPool([...teamMap.entries()],5,async([id,name])=>{
      const payload=await getJSON("https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/"+currentSeason()+"/types/2/teams/"+encodeURIComponent(id)+"/leaders?limit=100");
      return {name,players:collectTeamLeaders(payload)};
    });
    const candidates=new Map();
    leadersByTeam.filter(Boolean).forEach(team=>team.players.forEach(player=>{
      if(!candidates.has(player.id))candidates.set(player.id,{...player,team:team.name});
    }));
    const playerList=[...candidates.values()];
    if(!playerList.length) throw new Error("ESPN returned no readable team leaders for the selected games. The schedule is available, but player trends could not be loaded.");
    await runPool(playerList.filter(player=>!player.name),6,async player=>{
      const extractName=payload=>{
        const queue=[payload];let checked=0;
        while(queue.length&&checked++<100){
          const value=queue.shift();
          if(!value||typeof value!=="object")continue;
          const name=value.displayName||value.fullName||value.shortName;
          if(typeof name==="string"&&name.trim()&&name.toLowerCase()!=="athlete")return name.trim();
          if(value.athlete&&typeof value.athlete==="object")queue.unshift(value.athlete);
          Object.values(value).forEach(child=>{if(child&&typeof child==="object")queue.push(child);});
        }
        return null;
      };
      try {
        const athlete=await getJSON(ESPN_API+"/athletes/"+encodeURIComponent(player.id));
        player.name=extractName(athlete);
      } catch(error) { console.warn("ESPN site athlete lookup failed",player.id,error); }
      if(!player.name) {
        try {
          const athlete=await getJSON("https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/athletes/"+encodeURIComponent(player.id)+"?lang=en&region=us");
          player.name=extractName(athlete);
        } catch(error) { console.warn("ESPN core athlete lookup failed",player.id,error); }
      }
      return player;
    });
    const namedPlayers=playerList.filter(player=>player.name);
    if(!namedPlayers.length)throw new Error("ESPN returned player IDs, but athlete names could not be resolved. Try scanning again later.");
    autoTrendCache[scanDate]={loading:true,message:"Checking recent game logs for "+namedPlayers.length+" named team leaders…"};
    renderAutoTrends();
    const marketDefs=[["points","Points"],["rebounds","Rebounds"],["assists","Assists"],["threes","3-pointers"],["pra","PRA"]];
    const scanned=await runPool(namedPlayers,6,async player=>{
      const payload=await getJSON(ESPN_WEB_API+"/athletes/"+encodeURIComponent(player.id)+"/gamelog?season="+currentSeason());
      const logs=flattenGameLog(payload),trends=[];
      marketDefs.forEach(([market,marketLabel])=>{
        const values=logs.map(row=>statValue(row,market)).filter(value=>value!==null&&Number.isFinite(value));
        if(values.length<8)return;
        const recent=values.slice(0,5),previous=values.slice(5,10);
        if(recent.length<5||previous.length<3)return;
        const recentAvg=recent.reduce((sum,value)=>sum+value,0)/recent.length;
        const previousAvg=previous.reduce((sum,value)=>sum+value,0)/previous.length;
        trends.push({player:player.name,team:player.team,marketLabel,recent:recentAvg,previous:previousAvg,delta:recentAvg-previousAvg});
      });
      return trends;
    });
    const rows=scanned.filter(Boolean).flat().sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
    autoTrendCache[scanDate]={loading:false,rows,playerCount:playerList.length,updated:new Date().toISOString()};
    renderAutoTrends();
  } catch(error) {
    console.warn("CourtPicks automatic trend scan:",error);
    autoTrendCache[scanDate]={loading:false,rows:[],playerCount:0,updated:new Date().toISOString(),error:error?.message||"The ESPN trend scan failed. Please try again."};
    renderAutoTrends();
  } finally {
    autoTrendBusy=false;button.disabled=false;button.textContent="SCAN PLAYER TRENDS";
  }
}

function ensureResearchPanels() {
  if(!$("#cp-research-tools") && $("#props")) {
    const panel=document.createElement("article");panel.className="panel cp-extra";panel.id="cp-research-tools";
    panel.innerHTML='<div class="panel-head"><div><small>LIVE PLAYER GAME LOGS</small><h3>Analyze a real player prop</h3></div><span class="tiny-tag">ESPN DATA</span></div>' +
      '<div class="cp-form"><label>TEAM<select id="cp-team"><option value="">Loading NBA teams…</option></select></label><label>SEARCH PLAYER<input id="cp-player-search" type="search" placeholder="Type player name…" disabled></label><label>PLAYER<select id="cp-player-select" disabled><option value="">Choose team first</option></select></label><label>STAT / MARKET<select id="cp-market"><option value="points">Points</option><option value="rebounds">Rebounds</option><option value="assists">Assists</option><option value="threes">3-pointers made</option><option value="pra">PRA</option></select></label><label>PICK SIDE<select id="cp-side"><option value="OVER">Over</option><option value="UNDER">Under</option></select></label><label>PROP LINE<input id="cp-line" type="number" step="0.5" min="0" placeholder="e.g. 24.5"></label><label>GAME SAMPLE<select id="cp-window"><option value="5">Last 5 games</option><option value="10">Last 10 games</option><option value="20" selected>Last 20 games</option></select></label></div>' +
      '<div class="cp-actions"><button class="cta" id="cp-load-player" type="button">LOAD PLAYER GAME LOG</button><button class="cp-secondary" id="cp-analyze" type="button" disabled>ANALYZE PROP</button><button class="cp-secondary" id="cp-add" type="button" disabled>ADD TO SLIP & TRACK</button></div>' +
      '<div id="cp-analysis" aria-live="polite"><p class="cp-hint">Choose a team and player, load the available ESPN game log, then enter a market line.</p></div>';
    $("#props").appendChild(panel);
  }
  if(!$("#cp-auto-trends-panel") && $("#picks")) {
    const panel=document.createElement("article");panel.className="panel cp-extra";panel.id="cp-auto-trends-panel";
    panel.innerHTML='<div class="panel-head"><div><small>AUTOMATIC ESPN SCAN · SELECTED PHT DATE</small><h3>Top Player Trends</h3></div><span class="tiny-tag">AUTO SCAN</span></div><p class="cp-hint">Scans team statistical leaders from the selected slate, then compares each player’s last 5 appearances with the previous 5. UP/DOWN shows recent form only—not a betting recommendation or live prop line.</p><div class="cp-actions"><button class="cta" id="cp-scan-trends" type="button">SCAN PLAYER TRENDS</button></div><div id="cp-auto-trends" aria-live="polite"></div>';
    $("#picks").appendChild(panel);
  }
  if(!$("#cp-pick-note") && $("#picks")) {
    const panel=document.createElement("article");panel.className="panel cp-extra";panel.id="cp-pick-note";
    panel.innerHTML='<div class="panel-head"><div><small>MANUAL RESEARCH · HISTORICAL SIGNALS</small><h3>Saved Manual Trends</h3></div><span class="tiny-tag">DATA-RANKED</span></div><p class="cp-hint">Ranked only from player props you manually analyzed for the selected PHT date. A trend is shown only with at least 5 readable games and a 55%+ historical hit rate. These are historical signals, not guaranteed predictions.</p><div id="cp-best-picks"></div><button class="cta" type="button" data-go="props">RESEARCH PLAYER PROPS →</button>';
    $("#picks").appendChild(panel);
  }
  if(!$("#cp-slip")) {
    const panel=document.createElement("article");panel.className="panel cp-extra";panel.id="cp-slip-panel";
    panel.innerHTML='<div class="panel-head"><div><small>YOUR SELECTIONS</small><h3>Parlay research slip</h3></div><button class="text-btn" id="cp-clear-slip" type="button">CLEAR ALL</button></div><div id="cp-slip"></div><p class="cp-hint">Planning tool only. No bets are placed and no sportsbook payout is calculated.</p>';
    $("#parlay")?.prepend(panel);
  }
  if(!$("#cp-history")) {
    const panel=document.createElement("article");panel.className="panel cp-extra";panel.id="cp-history-panel";
    panel.innerHTML='<div class="panel-head"><div><small>LOCAL HISTORY</small><h3>Saved research picks</h3></div><button class="text-btn" id="cp-clear-history" type="button">CLEAR HISTORY</button></div><div id="cp-history"></div><p class="cp-hint">Saved only in this browser. Settle results after games finish.</p>';
    $("#tracker")?.appendChild(panel);
  }
}
function findPlayers(data) {
  const found=new Map();
  function walk(value) {
    if(!value || typeof value!=="object")return;
    if(Array.isArray(value)){value.forEach(walk);return;}
    const id=value.id;
    const name=value.displayName || value.fullName || value.name;
    const hasPlayerClues=value.position || value.jersey || value.headshot || value.statistics || value.links;
    if(id && name && /^\d+$/.test(String(id)) && hasPlayerClues && !found.has(String(id))) {
      found.set(String(id),{id:String(id),name:String(name),position:value.position?.abbreviation || value.position?.name || ""});
    }
    Object.values(value).forEach(walk);
  }
  walk(data);
  return [...found.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
async function loadTeams() {
  const select=$("#cp-team");if(!select)return;
  select.innerHTML='<option value="">Loading teams…</option>';
  try {
    const data=await getJSON(ESPN_API+"/teams?limit=100");
    teams=(data.sports||[]).flatMap(s=>s.leagues||[]).flatMap(l=>l.teams||[]).map(item=>item.team||item).filter(team=>team.id&&team.displayName);
    if(!teams.length)throw new Error("No teams returned");
    select.innerHTML='<option value="">Select NBA team</option>'+teams.sort((a,b)=>a.displayName.localeCompare(b.displayName)).map(team=>'<option value="'+escapeHTML(team.id)+'">'+escapeHTML(team.displayName)+'</option>').join("");
  } catch(error) {
    select.innerHTML='<option value="">Team feed unavailable</option>';
    $("#cp-analysis").innerHTML='<p class="cp-hint">ESPN team data is unavailable right now. Try again later.</p>';
    console.warn("CourtPicks teams:",error);
  }
}
function renderRosterOptions(query="") {
  const select=$("#cp-player-select");if(!select)return;
  const normalized=query.trim().toLowerCase();
  const visible=rosterPlayers.filter(player=>player.name.toLowerCase().includes(normalized));
  select.innerHTML='<option value="">'+(visible.length?"Select player":"No matching players")+'</option>'+visible.map(player=>'<option value="'+escapeHTML(player.id)+'">'+escapeHTML(player.name)+(player.position?" · "+escapeHTML(player.position):"")+'</option>').join("");
  select.disabled=!visible.length;
}
async function loadRoster() {
  const teamId=$("#cp-team")?.value,select=$("#cp-player-select");
  if(!teamId||!select)return;
  selectedPlayer=null;playerLogs=[];analyzedPick=null;
  $("#cp-analyze").disabled=true;$("#cp-add").disabled=true;
  select.disabled=true;select.innerHTML='<option value="">Loading roster…</option>';
  const searchField=$("#cp-player-search");if(searchField){searchField.disabled=true;searchField.value="";}
  try {
    const data=await getJSON(ESPN_API+"/teams/"+encodeURIComponent(teamId)+"/roster");
    rosterPlayers=findPlayers(data);
    if(!rosterPlayers.length)throw new Error("Roster did not contain players");
    const search=$("#cp-player-search");if(search){search.disabled=false;search.value="";}
    renderRosterOptions();
    $("#cp-analysis").innerHTML='<p class="cp-hint">Select a player, then load their game log.</p>';
  } catch(error) {
    select.innerHTML='<option value="">Roster unavailable</option>';
    $("#cp-analysis").innerHTML='<p class="cp-hint">Could not load this roster. ESPN may be temporarily unavailable.</p>';
    console.warn("CourtPicks roster:",error);
  }
}
function flattenGameLog(payload) {
  const rows=[];
  function addCollection(collection,labels=[]) {
    const entries=Array.isArray(collection)
      ? collection.map((game,index)=>[String(index),game])
      : Object.entries(collection||{});
    entries.forEach(([key,game])=>{
      if(!game||typeof game!=="object")return;
      const row={...game};
      const stats=game.stats ?? game.statistics ?? game.values;
      if(Array.isArray(stats))labels.forEach((label,i)=>{if(label)row[label]=stats[i];});
      else if(stats && typeof stats==="object")Object.assign(row,stats);
      if(!row.eventId && !row.id && !row.gameId)row.eventId=String(key);
      rows.push(row);
    });
  }
  addCollection(payload.events,payload.labels||payload.names||[]);
  addCollection(payload.games,payload.labels||payload.names||[]);
  addCollection(payload.gameLog,payload.labels||payload.names||[]);
  (payload.seasonTypes||[]).forEach(type=>(type.categories||[]).forEach(category=>{
    const labels=category.labels||category.names||payload.labels||payload.names||[];
    addCollection(category.events,labels);
  }));
  const unique=new Map();
  rows.forEach((row,index)=>{
    const key=String(row.eventId||row.id||row.gameId||row.date||row.gameDate||index);
    unique.set(key,row);
  });
  return [...unique.values()].sort((a,b)=>{
    const first=Date.parse(a.date||a.gameDate||a.eventDate||"");
    const second=Date.parse(b.date||b.gameDate||b.eventDate||"");
    if(Number.isFinite(first)&&Number.isFinite(second))return second-first;
    return 0;
  });
}
function statValue(row,market) {
  const source=row.stats && typeof row.stats==="object" && !Array.isArray(row.stats) ? {...row,...row.stats} : row;
  const keys=Object.keys(source||{});
  const normalized=value=>String(value).toLowerCase().replace(/[^a-z0-9]/g,"");
  const get=names=>{
    for(const name of names) {
      const key=keys.find(candidate=>normalized(candidate)===normalized(name));
      if(key!==undefined && source[key]!==null && source[key]!==undefined && source[key]!=="") {
        const match=String(source[key]).match(/^\s*(-?\d+(?:\.\d+)?)/);
        if(match)return Number(match[1]);
      }
    }
    return null;
  };
  if(market==="pra") {
    const points=get(["points","pts"]),rebounds=get(["rebounds","reb","totalRebounds"]),assists=get(["assists","ast"]);
    return points===null||rebounds===null||assists===null?null:points+rebounds+assists;
  }
  if(market==="threes") {
    const made=get(["threePointFieldGoalsMade","threePointersMade","3pm","3pt","threePointMade"]);
    if(made!==null)return made;
    for(const key of keys) {
      if(!["3pt","3pm","threepointfieldgoals","threepointers"].includes(normalized(key)))continue;
      const match=String(source[key]??"").match(/^\s*(\d+)\s*[-/]\s*\d+/);
      if(match)return Number(match[1]);
    }
    return null;
  }
  const fields={points:["points","pts"],rebounds:["rebounds","reb","totalRebounds"],assists:["assists","ast"]};
  return get(fields[market]||[]);
}
async function loadPlayerLog() {
  const id=$("#cp-player-select")?.value;
  if(!id){$("#cp-analysis").innerHTML='<p class="cp-hint">Choose a player first.</p>';return;}
  selectedPlayer=rosterPlayers.find(player=>player.id===id)||null;
  playerLogs=[];analyzedPick=null;
  $("#cp-analyze").disabled=true;$("#cp-add").disabled=true;
  $("#cp-analysis").innerHTML='<p class="cp-hint">Loading ESPN game log…</p>';
  try {
    const season=currentSeason();
    const data=await getJSON(ESPN_WEB_API+"/athletes/"+encodeURIComponent(id)+"/gamelog?season="+season);
    playerLogs=flattenGameLog(data);
    if(!playerLogs.length)throw new Error("No readable game-log entries");
    $("#cp-analysis").innerHTML='<p class="cp-hint">Loaded '+playerLogs.length+' game-log entries for '+escapeHTML(selectedPlayer?.name||"this player")+'. Enter a market line and analyze.</p>';
    $("#cp-analyze").disabled=false;
  } catch(error) {
    playerLogs=[];$("#cp-analysis").innerHTML='<p class="cp-hint">No readable game log returned. The feed may have changed or this player may not have current-season entries.</p>';
    console.warn("CourtPicks game log:",error);
  }
}
function analyzeProp() {
  const lineText=$("#cp-line")?.value;
  const line=Number(lineText);
  const market=$("#cp-market")?.value;
  const windowSize=Number($("#cp-window")?.value||20);
  analyzedPick=null;$("#cp-add").disabled=true;
  if(!selectedPlayer||!playerLogs.length){$("#cp-analysis").innerHTML='<p class="cp-hint">Load a player game log first.</p>';return;}
  if(lineText===""||!Number.isFinite(line)||line<0){$("#cp-analysis").innerHTML='<p class="cp-hint">Enter a valid non-negative market line.</p>';return;}
  const all=playerLogs.map(row=>statValue(row,market)).filter(value=>value!==null&&Number.isFinite(value));
  const sample=all.slice(0,windowSize);
  if(sample.length<3){$("#cp-analysis").innerHTML='<p class="cp-hint">Only '+sample.length+' readable results were found. At least 3 are required; missing stats were not counted as zero.</p>';return;}
  const over=sample.filter(value=>value>line).length;
  const under=sample.filter(value=>value<line).length;
  const pushes=sample.filter(value=>value===line).length;
  const decided=over+under;
  const average=sample.reduce((sum,value)=>sum+value,0)/sample.length;
  const sorted=[...sample].sort((a,b)=>a-b);
  const middle=Math.floor(sorted.length/2);
  const median=sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
  const overRate=decided?over/decided*100:null;
  const underRate=decided?under/decided*100:null;
  const marketLabel=$("#cp-market").selectedOptions[0]?.textContent||market;
  const selectedTeam=teams.find(team=>String(team.id)===$("#cp-team")?.value);
  const selectedGame=scheduleCache.find(event=>{const pair=getTeams(event);return [pair.home,pair.away].some(entry=>String(entry?.team?.id||"")===String(selectedTeam?.id||""));});
  const opponent=selectedGame?(()=>{const pair=getTeams(selectedGame);const other=[pair.home,pair.away].find(entry=>String(entry?.team?.id||"")!==String(selectedTeam?.id||""));return other?.team?.displayName||other?.team?.name||"";})():"";
  analyzedPick={player:selectedPlayer.name,playerId:selectedPlayer.id,team:selectedTeam?.displayName||"",teamId:selectedTeam?.id||"",opponent,market:marketLabel,marketKey:market,line,hitRate:overRate===null?"—":overRate.toFixed(1),underRate:underRate===null?"—":underRate.toFixed(1),average:average.toFixed(1),median:median.toFixed(1),pushes,sample:sample.length,window:windowSize,result:"PENDING",saved:new Date().toISOString()};
  saveBestPick(analyzedPick);
  $("#cp-analysis").innerHTML='<div class="cp-stats cp-stats-wide"><div><small>OVER</small><b>'+(overRate===null?"—":overRate.toFixed(1)+"%")+'</b><small>'+over+' / '+decided+' decided</small></div><div><small>UNDER</small><b>'+(underRate===null?"—":underRate.toFixed(1)+"%")+'</b><small>'+under+' / '+decided+' decided</small></div><div><small>AVERAGE</small><b>'+average.toFixed(1)+'</b><small>Sample mean</small></div><div><small>MEDIAN</small><b>'+median.toFixed(1)+'</b><small>Middle result</small></div><div><small>PUSHES</small><b>'+pushes+'</b><small>Exactly at line</small></div></div><p class="cp-hint">ESPN game log · '+sample.length+' of the latest '+windowSize+' readable games. Over/under rates exclude pushes. Historical results are not predictions. Verify player availability, role, minutes and the current market line.</p>';
  $("#cp-add").disabled=false;
}
function renderSlip() {
  const area=$("#cp-slip");if(!area)return;
  area.innerHTML=slip.length?slip.map((item,index)=>'<div class="cp-leg"><div><b>'+escapeHTML(item.player)+'</b><small>'+escapeHTML(item.market)+' '+escapeHTML(item.line)+' · Over '+escapeHTML(item.hitRate)+'% / Under '+escapeHTML(item.underRate??"—")+'% · '+escapeHTML(item.sample)+' games</small></div><button class="cp-remove" type="button" data-cp-remove="'+index+'">REMOVE</button></div>').join(""):'<div class="cp-hint">No selections yet. Analyze a player prop to add it here.</div>';
}
function renderHistory() {
  const area=$("#cp-history");if(!area)return;
  const wins=history.filter(item=>item.result==="WIN").length;
  const losses=history.filter(item=>item.result==="LOSS").length;
  const pushes=history.filter(item=>item.result==="PUSH").length;
  const settled=wins+losses;
  const values=[wins,losses,pushes,settled?(wins/settled*100).toFixed(1)+"%":"—"];
  $$("#tracker .record-grid b").forEach((node,index)=>{if(values[index]!==undefined)node.textContent=values[index];});
  const badge=$("#tracker .section-title .status");if(badge)badge.textContent=history.length+" SAVED";
  area.innerHTML=history.length?history.map((item,index)=>'<div class="cp-leg"><div><b>'+escapeHTML(item.player)+' · '+escapeHTML(item.market)+' '+escapeHTML(item.line)+'</b><small>Over '+escapeHTML(item.hitRate)+'% · Under '+escapeHTML(item.underRate??"—")+'% · '+escapeHTML(item.sample)+' games · '+new Date(item.saved).toLocaleDateString("en-PH")+'</small></div><select data-cp-result="'+index+'" aria-label="Pick result"><option value="PENDING">PENDING</option><option value="WIN">WIN</option><option value="LOSS">LOSS</option><option value="PUSH">PUSH</option></select></div>').join(""):'<div class="cp-hint">No saved picks yet.</div>';
  $$("[data-cp-result]",area).forEach(select=>{select.value=history[Number(select.dataset.cpResult)]?.result||"PENDING";});
}
function addPickToSlip() {
  if(!analyzedPick)return;
  const duplicate=slip.some(item=>item.player===analyzedPick.player&&item.market===analyzedPick.market&&String(item.line)===String(analyzedPick.line));
  if(duplicate){$("#cp-analysis").insertAdjacentHTML("beforeend",'<p class="cp-hint">This player and market are already in your parlay slip.</p>');return;}
  const side=$("#cp-side")?.value||"OVER";
  const item={...analyzedPick,side,americanOdds:"",id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7)};
  slip.push(item);history.push({...item});
  saveResearch();renderSlip();renderHistory();
  $("#cp-add").disabled=true;
  $("#cp-analysis").insertAdjacentHTML("beforeend",'<p class="cp-hint">Saved to your parlay slip and pick tracker.</p>');
}
function addResearchStyles() {
  if($("#cp-research-styles"))return;
  const style=document.createElement("style");style.id="cp-research-styles";
  style.textContent=
    '.cp-best-row{display:flex;align-items:center;gap:11px;padding:11px;margin:7px 0;background:#171e25;border:1px solid #28313b;border-radius:7px}.cp-best-rank{font:800 17px "Barlow Condensed";color:#ff9a60;min-width:24px}.cp-best-main{min-width:0;flex:1}.cp-best-main b,.cp-best-main small{display:block}.cp-best-main b{font-size:14px}.cp-best-main small{font-size:11px;color:#aab4be;letter-spacing:0;line-height:1.5;margin-top:3px}.cp-best-signal{text-align:right;min-width:65px}.cp-best-signal b,.cp-best-signal strong{display:block}.cp-best-signal b{font-size:10px;letter-spacing:.8px}.cp-best-signal strong{font:800 19px "Barlow Condensed"}.cp-best-signal.over{color:#8bdcaa}.cp-best-signal.under{color:#ffad75}' +
    '.cp-extra{margin-top:14px}.cp-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}' +
    '.cp-form label{display:grid;gap:6px;color:#aab4be;font-size:11px;letter-spacing:.8px}' +
    '.cp-form input,.cp-form select,.cp-leg select{width:100%;min-width:0;background:#0b0f13;border:1px solid #303b46;color:#f4f6f8;padding:9px;border-radius:5px;font:12px Inter,Arial,sans-serif}' +
    '.cp-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.cp-actions button{margin-top:0;cursor:pointer}.cp-actions button:disabled{opacity:.4;cursor:not-allowed}' +
    '.cp-hint{font-size:12px;color:#aab4be;line-height:1.65}.cp-secondary{background:#26313b;border:1px solid #394652;color:#f4f6f8;padding:9px 12px;border-radius:4px;font-size:11px;font-weight:800}' +
    '.cp-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}.cp-stats-wide{grid-template-columns:repeat(5,minmax(0,1fr))}' +
    '.cp-stats>div{background:#171e25;border:1px solid #28313b;border-radius:6px;padding:10px;min-width:0}.cp-stats small,.cp-stats b{display:block}.cp-stats small{font-size:10px;color:#aab4be;letter-spacing:.3px}.cp-stats b{font:800 20px "Barlow Condensed";margin:6px 0}' +
    '.cp-leg{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;background:#171e25;border:1px solid #28313b;border-radius:6px;margin:7px 0}.cp-leg>div{min-width:0}.cp-leg b,.cp-leg small{display:block}.cp-leg small{font-size:11px;color:#aab4be;letter-spacing:0;margin-top:4px;line-height:1.5}.cp-remove{border:0;background:none;color:#ff9879;font-size:11px;font-weight:800;cursor:pointer}.cp-leg select{width:auto;max-width:125px}' +
    '@media(max-width:900px){.cp-stats-wide{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:600px){.cp-form,.cp-stats,.cp-stats-wide{grid-template-columns:repeat(2,minmax(0,1fr))}.cp-leg{align-items:flex-start}.cp-leg select{max-width:110px}}@media(max-width:380px){.cp-form,.cp-stats,.cp-stats-wide{grid-template-columns:1fr}}';
  document.head.appendChild(style);
}
function setupResearchEvents() {
  $("#cp-scan-trends")?.addEventListener("click",scanSlateTrends);
  $("#cp-team")?.addEventListener("change",loadRoster);
  $("#cp-player-search")?.addEventListener("input",event=>{renderRosterOptions(event.target.value);selectedPlayer=null;playerLogs=[];analyzedPick=null;if($("#cp-analyze"))$("#cp-analyze").disabled=true;if($("#cp-add"))$("#cp-add").disabled=true;});
  $("#cp-player-select")?.addEventListener("change",()=>{
    selectedPlayer=null;playerLogs=[];analyzedPick=null;
    $("#cp-analyze").disabled=true;$("#cp-add").disabled=true;
    $("#cp-analysis").innerHTML='<p class="cp-hint">Load this player’s game log before analyzing.</p>';
  });
  $("#cp-load-player")?.addEventListener("click",loadPlayerLog);
  $("#cp-analyze")?.addEventListener("click",analyzeProp);
  $("#cp-add")?.addEventListener("click",addPickToSlip);
  $("#cp-line")?.addEventListener("input",()=>{analyzedPick=null;if($("#cp-add"))$("#cp-add").disabled=true;});
  $("#cp-market")?.addEventListener("change",()=>{analyzedPick=null;if($("#cp-add"))$("#cp-add").disabled=true;});
  $("#cp-window")?.addEventListener("change",()=>{analyzedPick=null;if($("#cp-add"))$("#cp-add").disabled=true;});
  $("#cp-clear-slip")?.addEventListener("click",()=>{slip=[];saveResearch();renderSlip();});
  $("#cp-clear-history")?.addEventListener("click",()=>{if(confirm("Clear all saved pick history from this browser?")){history=[];saveResearch();renderHistory();}});
  document.addEventListener("click",event=>{
    const remove=event.target.closest("[data-cp-remove]");
    if(remove){slip.splice(Number(remove.dataset.cpRemove),1);saveResearch();renderSlip();}
  });
  document.addEventListener("change",event=>{
    const select=event.target.closest("[data-cp-result]");
    if(select){const item=history[Number(select.dataset.cpResult)];if(item){item.result=select.value;saveResearch();renderHistory();}}
  });
}

document.addEventListener("DOMContentLoaded",()=>{
  addScheduleStyles();
  addResearchStyles();
  setupNavigation();
  ensureResearchPanels();
  setupResearchEvents();
  renderSlip();
  renderHistory();
  ensureDateControls();
  renderBestPicks();
  renderAutoTrends();
  $$(".cp-date-input").forEach(input=>input.value=selectedDate);
  document.addEventListener("change",event=>{if(event.target.matches(".cp-date-input"))setScheduleDate(event.target.value);});
  document.addEventListener("click",event=>{
    const step=event.target.closest("[data-cp-date-step]");
    if(step){setScheduleDate(shiftDate(selectedDate,Number(step.dataset.cpDateStep)));return;}
    const search=event.target.closest(".cp-date-search");
    if(search){const control=search.closest(".cp-date-control");const input=control?.querySelector(".cp-date-input");if(input?.value)setScheduleDate(input.value);}
  });
  loadTeams();
  loadSelectedDate();
  if(scheduleTimer)clearInterval(scheduleTimer);
  scheduleTimer=setInterval(()=>loadSelectedDate(),5*60*1000);
});
