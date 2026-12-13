
const NBA_API =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";

const PHT = "Asia/Manila";
const NBA_TZ = "America/New_York";

const $ = (selector, root = document) => root.querySelector(selector);

function dateInZone(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const values = {};
  parts.forEach(part => {
    if (part.type !== "literal") values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
}

function formatDate(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });
}

function formatTime(date) {
  return new Date(date).toLocaleTimeString("en-PH", {
    timeZone: PHT,
    hour: "numeric",
    minute: "2-digit"
  });
}

function getPHTGameDate(date) {
  return dateInZone(new Date(date), PHT);
}

function getNBAAbbreviation(team) {
  return team?.abbreviation || "NBA";
}

function getCompetitors(event) {
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors || [];

  return {
    home: competitors.find(team => team.homeAway === "home"),
    away: competitors.find(team => team.homeAway === "away")
  };
}

function gameStatus(event) {
  const status = event.status?.type;

  if (status?.completed) return "FINAL";
  if (status?.state === "in") return "LIVE";

  return "UPCOMING";
}

function createGameCard(event) {
  const { home, away } = getCompetitors(event);

  if (!home || !away) return "";

  const gameDate = getPHTGameDate(event.date);
  const time = formatTime(event.date);
  const status = gameStatus(event);

  const homeScore = home.score ?? "-";
  const awayScore = away.score ?? "-";

  const homeName = getNBAAbbreviation(home.team);
  const awayName = getNBAAbbreviation(away.team);

  return `
    <article class="cp-game-card">
      <div class="cp-game-top">
        <span>${gameDate === dateInZone(new Date(), PHT) ? "TODAY PHT" : formatDate(gameDate)}</span>
        <span class="cp-status ${status.toLowerCase()}">${status}</span>
      </div>

      <div class="cp-team-row">
        <div class="cp-team-info">
          <img src="${home.team.logo || ""}" alt="" class="cp-team-logo"
               onerror="this.style.display='none'">
          <div>
            <strong>${homeName}</strong>
            <small>${home.team.displayName || home.team.name || ""}</small>
          </div>
        </div>
        <strong class="cp-score">${homeScore}</strong>
      </div>

      <div class="cp-team-row">
        <div class="cp-team-info">
          <img src="${away.team.logo || ""}" alt="" class="cp-team-logo"
               onerror="this.style.display='none'">
          <div>
            <strong>${awayName}</strong>
            <small>${away.team.displayName || away.team.name || ""}</small>
          </div>
        </div>
        <strong class="cp-score">${awayScore}</strong>
      </div>

      <div class="cp-game-bottom">
        <span>${time} PHT</span>
        <span>${event.competitions?.[0]?.venue?.fullName || "NBA Arena"}</span>
      </div>
    </article>
  `;
}

function addGameStyles() {
  if ($("#cp-game-styles")) return;

  const style = document.createElement("style");
  style.id = "cp-game-styles";

  style.textContent = `
    .cp-game-card {
      background: #17191f;
      border: 1px solid #292c35;
      border-radius: 14px;
      padding: 16px;
      margin-bottom: 14px;
      color: #f5f5f5;
    }

    .cp-game-top, .cp-game-bottom {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      color: #9da3b0;
      font-size: 11px;
      margin-bottom: 14px;
    }

    .cp-team-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 0;
      gap: 12px;
    }

    .cp-team-info {
      display: flex;
      align-items: center;
      gap: 11px;
      min-width: 0;
    }

    .cp-team-info div {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .cp-team-info small {
      color: #9298a5;
      font-size: 11px;
    }

    .cp-team-logo {
      width: 34px;
      height: 34px;
      object-fit: contain;
    }

    .cp-score {
      font-size: 20px;
    }

    .cp-status {
      font-size: 10px;
      font-weight: 700;
      padding: 5px 8px;
      border-radius: 20px;
      background: #292c35;
    }

    .cp-status.live {
      color: #ff765e;
      background: #3b2424;
    }

    .cp-status.final {
      color: #a6adba;
    }

    .cp-game-bottom {
      border-top: 1px solid #292c35;
      padding-top: 12px;
      margin: 8px 0 0;
    }

    .cp-loading, .cp-empty, .cp-error {
      padding: 20px;
      text-align: center;
      color: #a3a8b3;
    }

    .cp-error { color: #ff8d75; }
  `;

  document.head.appendChild(style);
}

function prepareGameAreas() {
  let home = $("#home-games");
  let matchups = $("#matchup-games");

  if (!home) {
    const homePage = $("#home") || $('[data-page="home"]');
    if (homePage) {
      home = document.createElement("div");
      home.id = "home-games";
      homePage.appendChild(home);
    }
  }

  if (!matchups) {
    const matchupPage = $("#matchups") || $('[data-page="matchups"]');
    if (matchupPage) {
      matchups = document.createElement("div");
      matchups.id = "matchup-games";
      matchupPage.appendChild(matchups);
    }
  }

  return { home, matchups };
}

async function fetchNBAGames() {
  // NBA schedule follows the US Eastern calendar.
  const nbaDate = dateInZone(new Date(), NBA_TZ);
  const url = `${NBA_API}?dates=${nbaDate.replaceAll("-", "")}&limit=100`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Unable to load NBA schedule.");
  }

  const data = await response.json();
  return data.events || [];
}

function updateGameDateLabel(events) {
  const dateElement = $("#date");
  if (!dateElement) return;

  if (events.length) {
    const firstGameDate = getPHTGameDate(events[0].date);
    dateElement.textContent = formatDate(firstGameDate) + " PHT";
  } else {
    dateElement.textContent = formatDate(dateInZone(new Date(), PHT)) + " PHT";
  }
}

function updateGameCount(count) {
  const possibleIds = [
    "#games-today",
    "#gamesToday",
    "#today-games-count",
    "[data-games-count]"
  ];

  possibleIds.forEach(selector => {
    const element = $(selector);
    if (element) element.textContent = count;
  });
}

function displayGames(events) {
  const { home, matchups } = prepareGameAreas();

  const cards = events.length
    ? events.map(createGameCard).join("")
    : '<div class="cp-empty">No NBA games scheduled for this NBA date.</div>';

  if (home) home.innerHTML = cards;
  if (matchups) matchups.innerHTML = cards;

  updateGameDateLabel(events);
  updateGameCount(events.length);
}

async function loadGames() {
  addGameStyles();

  const { home, matchups } = prepareGameAreas();

  if (home) home.innerHTML = '<div class="cp-loading">Loading NBA games...</div>';
  if (matchups) matchups.innerHTML = '<div class="cp-loading">Loading NBA games...</div>';

  try {
    const events = await fetchNBAGames();

    events.sort((a, b) => new Date(a.date) - new Date(b.date));

    displayGames(events);
  } catch (error) {
    console.error("CourtPicks schedule error:", error);

    const errorMessage =
      '<div class="cp-error">Could not load NBA games. Please refresh the page.</div>';

    if (home) home.innerHTML = errorMessage;
    if (matchups) matchups.innerHTML = errorMessage;
  }
}

// Navigation
function setupNavigation() {
  const navLinks = document.querySelectorAll(
    ".nav-link, .nav-item, [data-page]"
  );

  navLinks.forEach(link => {
    link.addEventListener("click", () => {
      const pageName =
        link.dataset.page ||
        link.getAttribute("data-target") ||
        link.getAttribute("href")?.replace("#", "");

      if (!pageName) return;

      document.querySelectorAll(".page, .page-section").forEach(page => {
        page.classList.remove("active");
      });

      const target =
        document.getElementById(pageName) ||
        document.querySelector(`[data-page-content="${pageName}"]`);

      if (target) target.classList.add("active");

      navLinks.forEach(item => item.classList.remove("active"));
      link.classList.add("active");
    });
  });
}

// Clear parlay slip
function setupClearSlip() {
  const clearButton = $("#clear-slip");

  if (clearButton) {
    clearButton.addEventListener("click", () => {
      const slip = $("#parlay-slip");
      if (slip) {
        slip.innerHTML = '<p class="empty-slip">Your slip is empty.</p>';
      }
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setupNavigation();
  setupClearSlip();
  loadGames();

  // Refresh the schedule every five minutes.
  setInterval(loadGames, 5 * 60 * 1000);
});


// --- CourtPicks PHT schedule correction and safe research helpers ---
async function fetchNBAGames() {
  const target = dateInZone(new Date(), PHT);
  const shift = (key, amount) => {
    const d = new Date(key + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + amount);
    return d.toISOString().slice(0, 10);
  };
  const keys = [shift(target, -1), target, shift(target, 1)];
  const batches = await Promise.all(keys.map(async key => {
    const response = await fetch(NBA_API + "?dates=" + key.replaceAll("-", "") + "&limit=100");
    if (!response.ok) throw new Error("Unable to load NBA schedule (" + response.status + ").");
    const data = await response.json();
    return data.events || [];
  }));
  const unique = new Map();
  batches.flat().forEach(event => { if (event.id) unique.set(event.id, event); });
  return [...unique.values()]
    .filter(event => getPHTGameDate(event.date) === target)
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

function prepareGameAreas() {
  let home = $("#home-games");
  let matchups = $("#matchup-games");
  const homePanel = $("#home .content-grid .panel:last-child");
  const matchupPage = $("#matchups");
  if (!home && homePanel) {
    home = document.createElement("div");
    home.id = "home-games";
    homePanel.appendChild(home);
  }
  if (!matchups && matchupPage) {
    matchups = document.createElement("div");
    matchups.id = "matchup-games";
    matchupPage.appendChild(matchups);
  }
  return { home, matchups };
}

function displayGames(events) {
  const areas = prepareGameAreas();
  const cards = events.length
    ? events.map(createGameCard).join("")
    : '<div class="cp-empty">No NBA games scheduled for this Philippine date.</div>';
  if (areas.home) areas.home.innerHTML = cards;
  if (areas.matchups) areas.matchups.innerHTML = cards;
  updateGameDateLabel(events);
  updateGameCount(events.length);
  const homeEmpty = $("#home .content-grid .panel:last-child .empty");
  if (homeEmpty) homeEmpty.remove();
  const matchNotice = $("#matchups .notice");
  if (matchNotice) matchNotice.remove();
  const status = $(".sidebar-note strong");
  if (status) status.textContent = "SCHEDULE CONNECTED";
  const note = $(".sidebar-note p");
  if (note) note.textContent = "NBA schedule and game times are displayed in Philippine Time (Asia/Manila).";
  const labels = document.querySelectorAll(".section-title .status");
  labels.forEach(el => {
    if (el.textContent.includes("SCHEDULE") || el.textContent.includes("AWAITING")) el.textContent = "PHT SCHEDULE";
  });
}

async function loadGames() {
  addGameStyles();
  const areas = prepareGameAreas();
  if (areas.home) areas.home.innerHTML = '<div class="cp-loading">Loading NBA games in Philippine Time…</div>';
  if (areas.matchups) areas.matchups.innerHTML = '<div class="cp-loading">Loading NBA games in Philippine Time…</div>';
  try {
    const events = await fetchNBAGames();
    displayGames(events);
  } catch (error) {
    console.error("CourtPicks schedule error:", error);
    const message = '<div class="cp-error">NBA schedule feed is temporarily unavailable. No games or picks have been fabricated.</div>';
    if (areas.home) areas.home.innerHTML = message;
    if (areas.matchups) areas.matchups.innerHTML = message;
  }
}


// --- CourtPicks local research, parlay slip and pick tracking ---
function cpAddResearchUI() {
  if (!$("#cp-research-tools")) {
    const props = $("#props");
    if (props) {
      const panel = document.createElement("article");
      panel.className = "panel cp-extra";
      panel.id = "cp-research-tools";
      panel.innerHTML = '<div class="panel-head"><div><small>PLAYER PROP RESEARCH</small><h3>Test a line against recent results</h3></div><span class="tiny-tag">SAMPLE ANALYSIS</span></div>' +
        '<div class="cp-form"><label>PLAYER NAME<input id="cp-player" placeholder="e.g. Jayson Tatum"></label>' +
        '<label>MARKET<select id="cp-market"><option>Points</option><option>Rebounds</option><option>Assists</option><option>3-pointers made</option><option>PRA</option></select></label>' +
        '<label>PROP LINE<input id="cp-line" type="number" step="0.5" placeholder="e.g. 24.5"></label>' +
        '<label>RECENT GAME RESULTS<input id="cp-results" placeholder="e.g. 28, 22, 31, 19, 26"></label></div>' +
        '<p class="cp-hint">Enter verified box-score results yourself. Separate numbers with commas. This calculator never invents stats or claims a sportsbook line is live.</p>' +
        '<button class="cta" id="cp-analyze">ANALYZE SAMPLE</button> <button class="cp-secondary" id="cp-add" disabled>ADD TO SLIP & TRACK</button><div id="cp-analysis"></div>';
      props.appendChild(panel);
    }
  }
  if (!$("#cp-pick-note") && $("#picks")) {
    const p=document.createElement("div");p.className="panel cp-extra";p.id="cp-pick-note";
    p.innerHTML='<div class="panel-head"><div><small>DAILY PICKS</small><h3>Research-first recommendations</h3></div></div><p class="cp-hint">No fabricated picks or odds are shown. A pick should only be considered after checking the player’s recent box scores, role, injuries, opponent context and an actual available market line.</p><button class="cta" data-cp-go="props">OPEN PLAYER PROP RESEARCH →</button>';
    $("#picks").appendChild(p);
    p.querySelector("button").onclick=()=>document.querySelector('.nav-link[data-page="props"]')?.click();
  }
  if (!$("#cp-slip")) {
    const parlay=$("#parlay");
    if(parlay){const panel=document.createElement("article");panel.className="panel cp-extra";panel.innerHTML='<div class="panel-head"><div><small>YOUR SELECTIONS</small><h3>Research slip</h3></div><button class="text-btn" id="cp-clear-slip">CLEAR</button></div><div id="cp-slip"></div><p class="cp-hint">This is a planning tool only. It does not place bets or calculate sportsbook odds.</p>';parlay.prepend(panel);}
  }
  if (!$("#cp-history")) {
    const tracker=$("#tracker");
    if(tracker){const panel=document.createElement("article");panel.className="panel cp-extra";panel.innerHTML='<div class="panel-head"><div><small>LOCAL HISTORY</small><h3>Saved research picks</h3></div><button class="text-btn" id="cp-clear-history">CLEAR HISTORY</button></div><div id="cp-history"></div><p class="cp-hint">Saved only in this browser. Mark results after games finish to keep an honest record.</p>';tracker.appendChild(panel);}
  }
}
function cpRead(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}}
let cpSlip=cpRead("courtpicks_slip",[]), cpHistory=cpRead("courtpicks_history",[]), cpAnalyzed=null;
function cpSave(){localStorage.setItem("courtpicks_slip",JSON.stringify(cpSlip));localStorage.setItem("courtpicks_history",JSON.stringify(cpHistory));}
function cpRenderSlip(){
 const el=$("#cp-slip");if(!el)return;
 el.innerHTML=cpSlip.length?cpSlip.map((x,i)=>'<div class="cp-leg"><div><b>'+x.player+'</b><small>'+x.market+' '+x.line+' · '+x.hitRate+'% sample hit rate / '+x.sample+' games</small></div><button class="cp-remove" data-cp-remove="'+i+'">REMOVE</button></div>').join(""):'<div class="cp-hint">No selections yet. Analyze a prop to add it here.</div>';
 el.querySelectorAll("[data-cp-remove]").forEach(b=>b.onclick=()=>{cpSlip.splice(Number(b.dataset.cpRemove),1);cpSave();cpRenderSlip();});
}
function cpRenderHistory(){
 const el=$("#cp-history");if(!el)return;
 const wins=cpHistory.filter(x=>x.result==="WIN").length,losses=cpHistory.filter(x=>x.result==="LOSS").length,pushes=cpHistory.filter(x=>x.result==="PUSH").length,settled=wins+losses;
 const cards=$("#tracker .record-grid");
 if(cards){const vals=[wins,losses,pushes,settled?(wins/settled*100).toFixed(1)+"%":"—"];cards.querySelectorAll("b").forEach((b,i)=>b.textContent=vals[i]);}
 const badge=$("#tracker .section-title .status");if(badge)badge.textContent=cpHistory.length+" SAVED";
 el.innerHTML=cpHistory.length?cpHistory.map((x,i)=>'<div class="cp-leg"><div><b>'+x.player+' · '+x.market+' '+x.line+'</b><small>'+x.hitRate+'% sample hit rate · '+new Date(x.saved).toLocaleDateString()+'</small></div><select data-cp-result="'+i+'"><option value="PENDING">PENDING</option><option value="WIN">WIN</option><option value="LOSS">LOSS</option><option value="PUSH">PUSH</option></select></div>').join(""):'<div class="cp-hint">No saved picks yet.</div>';
 el.querySelectorAll("[data-cp-result]").forEach(s=>{s.value=cpHistory[Number(s.dataset.cpResult)].result;s.onchange=()=>{cpHistory[Number(s.dataset.cpResult)].result=s.value;cpSave();cpRenderHistory();};});
}
function cpAnalyze(){
 const player=$("#cp-player").value.trim(),market=$("#cp-market").value,line=Number($("#cp-line").value);
 const values=$("#cp-results").value.split(/[,;\s]+/).filter(Boolean).map(Number);
 const out=$("#cp-analysis"),add=$("#cp-add");cpAnalyzed=null;add.disabled=true;
 if(!player||!$("#cp-line").value||!Number.isFinite(line)||values.length<3||values.some(v=>!Number.isFinite(v)||v<0)){out.innerHTML='<p class="cp-hint">Please enter a player, a valid line, and at least three non-negative game results.</p>';return;}
 const wins=values.filter(v=>v>line).length,push=values.filter(v=>v===line).length,avg=values.reduce((a,b)=>a+b,0)/values.length,rate=wins/values.length*100;
 cpAnalyzed={player,market,line,hitRate:rate.toFixed(1),sample:values.length};
 out.innerHTML='<div class="cp-stats"><div><small>OVER RATE</small><b>'+rate.toFixed(1)+'%</b><small>'+wins+' / '+values.length+' games</small></div><div><small>AVERAGE</small><b>'+avg.toFixed(1)+'</b><small>Entered sample</small></div><div><small>PUSHES</small><b>'+push+'</b><small>Exactly at line</small></div></div><p class="cp-hint">Descriptive history only, not a prediction or guaranteed probability. Verify source, dates, minutes and player availability.</p>';
 add.disabled=false;
}
function cpStyles(){
 if($("#cp-style"))return;const s=document.createElement("style");s.id="cp-style";s.textContent=
 '.cp-extra{margin-top:15px}.cp-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.cp-form label{display:grid;gap:6px;color:#8995a1;font-size:9px;letter-spacing:1px}.cp-form input,.cp-form select,.cp-leg select{background:#0b0f13;border:1px solid #303b46;color:#f4f6f8;padding:10px;border-radius:5px;min-width:0}.cp-hint{font-size:10px;color:#8995a1;line-height:1.7}.cp-secondary{background:#26313b;border:1px solid #394652;color:#f4f6f8;padding:10px 13px;border-radius:4px;font-size:9px;font-weight:800}.cp-secondary:disabled{opacity:.4}.cp-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-top:14px}.cp-stats div{background:#171e25;padding:12px;border:1px solid #28313b;border-radius:6px}.cp-stats small,.cp-stats b{display:block}.cp-stats small{font-size:8px;color:#8995a1}.cp-stats b{font:800 22px "Barlow Condensed";margin:7px 0}.cp-leg{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px;background:#171e25;border:1px solid #28313b;border-radius:6px;margin:8px 0}.cp-leg b,.cp-leg small{display:block}.cp-leg small{font-size:9px;color:#8995a1;letter-spacing:0;margin-top:4px}.cp-remove{border:0;background:none;color:#ff9879;font-size:9px;cursor:pointer}@media(max-width:680px){.cp-form,.cp-stats{grid-template-columns:1fr}.cp-leg{align-items:flex-start;flex-direction:column}}';
 document.head.appendChild(s);
}
document.addEventListener("DOMContentLoaded",()=>{
 cpStyles();cpAddResearchUI();
 cpRenderSlip();cpRenderHistory();
});


// Keep all schedule counters and the Picks page synchronized with the Manila-day slate.
function updateGameCount(count) {
  const targets=["#games-today","#gamesToday","#today-games-count","[data-games-count]"];
  targets.forEach(selector=>document.querySelectorAll(selector).forEach(el=>el.textContent=String(count)));
  const metric=$("#home .metric-grid .metric:nth-child(2)");
  if(metric){const value=metric.querySelector("b");const note=metric.querySelector("span");if(value)value.textContent=String(count);if(note)note.textContent="Games on the Philippine calendar date";}
  const picks=$("#picks-games");
  if(picks)picks.innerHTML=count?games.map(createGameCard).join(""):'<div class="cp-empty">No games listed for this Philippine date.</div>';
}


// --- Live ESPN player-data research (unofficial public endpoints; gracefully optional) ---
function cpAddResearchUI() {
  const props=$("#props");
  if(props && !$("#cp-research-tools")) {
    const panel=document.createElement("article"); panel.className="panel cp-extra"; panel.id="cp-research-tools";
    panel.innerHTML='<div class="panel-head"><div><small>LIVE PLAYER GAME LOGS</small><h3>Analyze a real player prop</h3></div><span class="tiny-tag">ESPN DATA</span></div>'+
      '<div class="cp-form"><label>TEAM<select id="cp-team"><option value="">Loading NBA teams…</option></select></label>'+
      '<label>PLAYER<select id="cp-player-select" disabled><option value="">Choose team first</option></select></label>'+
      '<label>STAT / MARKET<select id="cp-market"><option value="points">Points</option><option value="rebounds">Rebounds</option><option value="assists">Assists</option><option value="threes">3-pointers made</option><option value="pra">PRA</option></select></label>'+
      '<label>PROP LINE<input id="cp-line" type="number" step="0.5" placeholder="e.g. 24.5"></label></div>'+
      '<div class="cp-actions"><button class="cta" id="cp-load-player">LOAD PLAYER GAME LOG</button><button class="cp-secondary" id="cp-analyze" disabled>ANALYZE PROP</button><button class="cp-secondary" id="cp-add" disabled>ADD TO SLIP & TRACK</button></div>'+
      '<div id="cp-analysis" aria-live="polite"><p class="cp-hint">Choose a team and player to retrieve available ESPN game logs. Enter a current market line; CourtPicks does not invent sportsbook odds.</p></div>';
    props.appendChild(panel);
  }
  if(!$("#cp-pick-note") && $("#picks")) {
    const p=document.createElement("div"); p.className="panel cp-extra"; p.id="cp-pick-note";
    p.innerHTML='<div class="panel-head"><div><small>DAILY PICKS</small><h3>Research-first recommendations</h3></div></div><p class="cp-hint">The schedule is live. Automated picks remain gated until current prop lines, recent player logs, minutes/role context and player availability can all be verified. No fake odds or made-up picks.</p>';
    $("#picks").appendChild(p);
  }
  if(!$("#cp-slip")) { const p=$("#parlay"); if(p){const a=document.createElement("article");a.className="panel cp-extra";a.innerHTML='<div class="panel-head"><div><small>YOUR SELECTIONS</small><h3>Research slip</h3></div><button class="text-btn" id="cp-clear-slip">CLEAR</button></div><div id="cp-slip"></div><p class="cp-hint">Research planner only. No bets are placed and sportsbook odds are not available here.</p>';p.prepend(a);} }
  if(!$("#cp-history")) { const p=$("#tracker"); if(p){const a=document.createElement("article");a.className="panel cp-extra";a.innerHTML='<div class="panel-head"><div><small>LOCAL HISTORY</small><h3>Saved research picks</h3></div><button class="text-btn" id="cp-clear-history">CLEAR HISTORY</button></div><div id="cp-history"></div><p class="cp-hint">Saved in this browser only. Mark results after games finish.</p>';p.appendChild(a);} }
}
let cpPlayerRows=[], cpSelectedPlayer=null, cpLastLog=[];
function cpEscape(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function cpJson(url){const response=await fetch(url);if(!response.ok)throw new Error("Provider returned HTTP "+response.status);return response.json();}
function cpSeasonYear(){const year=Number(new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Manila",year:"numeric"}).format(new Date()));const month=Number(new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Manila",month:"numeric"}).format(new Date()));return month>=7?year:year-1;}
async function cpLoadTeams(){
 const select=$("#cp-team");if(!select)return;
 try{
  const data=await cpJson("https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams?limit=100");
  const teams=(data.sports||[]).flatMap(s=>s.leagues||[]).flatMap(l=>l.teams||[]).map(x=>x.team||x).filter(t=>t.id&&t.displayName);
  if(!teams.length)throw new Error("No teams in response");
  select.innerHTML='<option value="">Select NBA team</option>'+teams.sort((a,b)=>a.displayName.localeCompare(b.displayName)).map(t=>'<option value="'+cpEscape(t.id)+'">'+cpEscape(t.displayName)+'</option>').join("");
 }catch(error){select.innerHTML='<option value="">Team feed unavailable</option>';console.warn("CourtPicks teams:",error);}
}
function cpFindPlayers(root){
 const found=[],seen=new Set();
 function walk(value){
  if(!value||typeof value!=="object")return;
  if(Array.isArray(value)){value.forEach(walk);return;}
  const id=value.id,name=value.displayName||value.fullName||value.name;
  if(id&&name&&/^\d+$/.test(String(id))&&!seen.has(String(id))&&(value.position||value.jersey||value.headshot||value.links||value.team)){
   seen.add(String(id));found.push({id:String(id),name:String(name),position:value.position?.abbreviation||value.position?.name||""});
  }
  Object.values(value).forEach(walk);
 }
 walk(root);return found;
}
async function cpLoadRoster(){
 const team=$("#cp-team")?.value,select=$("#cp-player-select");if(!team||!select)return;
 select.disabled=true;select.innerHTML="<option>Loading roster…</option>";cpSelectedPlayer=null;cpLastLog=[];
 try{
  const data=await cpJson("https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/"+encodeURIComponent(team)+"/roster");
  cpPlayerRows=cpFindPlayers(data);if(!cpPlayerRows.length)throw new Error("Roster did not contain recognizable player entries");
  select.innerHTML='<option value="">Select player</option>'+cpPlayerRows.sort((a,b)=>a.name.localeCompare(b.name)).map(p=>'<option value="'+cpEscape(p.id)+'">'+cpEscape(p.name)+(p.position?" · "+cpEscape(p.position):"")+'</option>').join("");
  select.disabled=false;
 }catch(error){select.innerHTML='<option value="">Roster unavailable</option>';$("#cp-analysis").innerHTML='<p class="cp-hint">Could not load the roster. Try again later.</p>';console.warn("CourtPicks roster:",error);}
}
function cpFlattenGamelog(payload){
 const labels=payload.labels||payload.statNames||payload.names||[],raw=[];
 const add=x=>{if(x&&typeof x==="object")raw.push(x);};
 if(Array.isArray(payload.events))payload.events.forEach(add);
 else if(payload.events&&typeof payload.events==="object")Object.entries(payload.events).forEach(([id,x])=>add({...x,eventId:x.eventId||id}));
 if(Array.isArray(payload.games))payload.games.forEach(add);
 if(Array.isArray(payload.gameLog))payload.gameLog.forEach(add);
 (payload.seasonTypes||[]).forEach(type=>(type.categories||[]).forEach(category=>(category.events||[]).forEach(add)));
 const unique=new Map();
 raw.forEach(game=>{
  const id=String(game.eventId||game.id||game.gameId||game.date||game.gameDate||unique.size);
  let row={...game};const stats=game.stats||game.statistics;
  if(Array.isArray(stats)&&labels.length)labels.forEach((label,i)=>row[label]=stats[i]);
  if(stats&&typeof stats==="object"&&!Array.isArray(stats))row={...row,...stats};
  unique.set(id,row);
 });
 return [...unique.values()];
}
function cpStatValue(row,market){
 const obj=row.stats&&typeof row.stats==="object"&&!Array.isArray(row.stats)?{...row,...row.stats}:row;
 const keys=Object.keys(obj||{});
 const get=names=>{for(const name of names){const key=keys.find(k=>k.toLowerCase().replace(/[^a-z0-9]/g,"")===name.toLowerCase().replace(/[^a-z0-9]/g,""));if(key!==undefined&&obj[key]!==""&&Number.isFinite(Number(obj[key])))return Number(obj[key]);}return null;};
 if(market==="pra"){const p=get(["points","pts"]),r=get(["rebounds","reb"]),a=get(["assists","ast"]);return p===null||r===null||a===null?null:p+r+a;}
 const map={points:["points","pts"],rebounds:["rebounds","reb","totalRebounds"],assists:["assists","ast"],threes:["threePointFieldGoalsMade","threePointersMade","3pm","3pt"]};
 return get(map[market]||[]);
}
async function cpLoadPlayerLog(){
 const id=$("#cp-player-select")?.value;if(!id){$("#cp-analysis").innerHTML='<p class="cp-hint">Choose a player first.</p>';return;}
 $("#cp-analysis").innerHTML='<p class="cp-hint">Loading ESPN player game log…</p>';
 try{
  const season=cpSeasonYear(),url="https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/"+encodeURIComponent(id)+"/gamelog?season="+season;
  const data=await cpJson(url);cpLastLog=cpFlattenGamelog(data);
  if(!cpLastLog.length)throw new Error("No readable game log");
  cpSelectedPlayer=cpPlayerRows.find(p=>p.id===id)||{id,name:"Selected player"};
  $("#cp-analysis").innerHTML='<p class="cp-hint">Loaded '+cpLastLog.length+' game-log entries for '+cpEscape(cpSelectedPlayer.name)+'. Enter a market line and analyze.</p>';
  $("#cp-analyze").disabled=false;
 }catch(error){cpLastLog=[];$("#cp-analyze").disabled=true;$("#cp-analysis").innerHTML='<p class="cp-hint">No readable game log returned. ESPN may have changed its response or this player may not have current-season entries.</p>';console.warn("CourtPicks gamelog:",error);}
}
function cpAnalyze(){
 const market=$("#cp-market").value,line=Number($("#cp-line").value);
 if(!cpSelectedPlayer||!cpLastLog.length){$("#cp-analysis").innerHTML='<p class="cp-hint">Load a player game log first.</p>';return;}
 if(!$("#cp-line").value||!Number.isFinite(line)){$("#cp-analysis").innerHTML='<p class="cp-hint">Enter the current prop line you want to research.</p>';return;}
 const sample=cpLastLog.map(row=>cpStatValue(row,market)).filter(v=>v!==null&&Number.isFinite(v)).slice(0,20);
 if(sample.length<3){$("#cp-analysis").innerHTML='<p class="cp-hint">Not enough readable stats for this market. No substitute or invented stats were used.</p>';return;}
 const wins=sample.filter(v=>v>line).length,losses=sample.filter(v=>v<line).length,pushes=sample.filter(v=>v===line).length,avg=sample.reduce((a,b)=>a+b,0)/sample.length,rate=wins+losses?wins/(wins+losses)*100:null;
 cpAnalyzed={player:cpSelectedPlayer.name,market:$("#cp-market").selectedOptions[0].textContent,line,hitRate:rate===null?"—":rate.toFixed(1),sample:sample.length};
 $("#cp-analysis").innerHTML='<div class="cp-stats"><div><small>OVER HIT RATE</small><b>'+(rate===null?"—":rate.toFixed(1)+"%")+'</b><small>'+wins+' wins / '+losses+' losses</small></div><div><small>AVERAGE</small><b>'+avg.toFixed(1)+'</b><small>Last '+sample.length+' logged games</small></div><div><small>PUSHES</small><b>'+pushes+'</b><small>Exactly at line</small></div></div><p class="cp-hint">Source: ESPN player game log · '+cpSeasonYear()+' season. Hit rate excludes pushes. Historical frequency is not a prediction. Check minutes, role, injury status and current line.</p>';
 $("#cp-add").disabled=false;
}
document.addEventListener("DOMContentLoaded",()=>{
 cpLoadTeams();
 $("#cp-team")?.addEventListener("change",cpLoadRoster);
 $("#cp-player-select")?.addEventListener("change",()=>{cpSelectedPlayer=null;cpLastLog=[];$("#cp-analyze").disabled=true;$("#cp-add").disabled=true;});
 $("#cp-load-player")?.addEventListener("click",cpLoadPlayerLog);
 $("#cp-analyze")?.addEventListener("click",cpAnalyze);
 $("#cp-add")?.addEventListener("click",()=>{if(!cpAnalyzed)return;const item={...cpAnalyzed,result:"PENDING",saved:new Date().toISOString()};cpSlip.push(item);cpHistory.push(item);cpSave();cpRenderSlip();cpRenderHistory();$("#cp-add").disabled=true;});
 $("#cp-clear-slip")?.addEventListener("click",()=>{cpSlip=[];cpSave();cpRenderSlip();});
 $("#cp-clear-history")?.addEventListener("click",()=>{if(confirm("Clear all locally saved pick history?")){cpHistory=[];cpSave();cpRenderHistory();}});
});


function cpRenderSlip(){
 const el=$("#cp-slip");if(!el)return;
 el.innerHTML=cpSlip.length?cpSlip.map((x,i)=>'<div class="cp-leg"><div><b>'+cpEscape(x.player)+'</b><small>'+cpEscape(x.market)+' '+cpEscape(x.line)+' · '+cpEscape(x.hitRate)+'% sample hit rate / '+cpEscape(x.sample)+' games</small></div><button class="cp-remove" data-cp-remove="'+i+'">REMOVE</button></div>').join(""):'<div class="cp-hint">No selections yet. Analyze a prop to add it here.</div>';
 el.querySelectorAll("[data-cp-remove]").forEach(b=>b.onclick=()=>{cpSlip.splice(Number(b.dataset.cpRemove),1);cpSave();cpRenderSlip();});
}
function cpRenderHistory(){
 const el=$("#cp-history");if(!el)return;
 const wins=cpHistory.filter(x=>x.result==="WIN").length,losses=cpHistory.filter(x=>x.result==="LOSS").length,pushes=cpHistory.filter(x=>x.result==="PUSH").length,settled=wins+losses;
 const cards=$("#tracker .record-grid");
 if(cards){const vals=[wins,losses,pushes,settled?(wins/settled*100).toFixed(1)+"%":"—"];cards.querySelectorAll("b").forEach((b,i)=>b.textContent=vals[i]);}
 const badge=$("#tracker .section-title .status");if(badge)badge.textContent=cpHistory.length+" SAVED";
 el.innerHTML=cpHistory.length?cpHistory.map((x,i)=>'<div class="cp-leg"><div><b>'+cpEscape(x.player)+' · '+cpEscape(x.market)+' '+cpEscape(x.line)+'</b><small>'+cpEscape(x.hitRate)+'% sample hit rate · '+new Date(x.saved).toLocaleDateString()+'</small></div><select data-cp-result="'+i+'"><option value="PENDING">PENDING</option><option value="WIN">WIN</option><option value="LOSS">LOSS</option><option value="PUSH">PUSH</option></select></div>').join(""):'<div class="cp-hint">No saved picks yet.</div>';
 el.querySelectorAll("[data-cp-result]").forEach(s=>{s.value=cpHistory[Number(s.dataset.cpResult)].result;s.onchange=()=>{cpHistory[Number(s.dataset.cpResult)].result=s.value;cpSave();cpRenderHistory();};});
}


// Final UI polish and tolerate ESPN's object-keyed game-log event collections.
(function cpResearchPolish(){
 const style=document.createElement("style");
 style.id="cp-research-polish";
 style.textContent='.cp-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}.cp-form label{display:grid;gap:7px;color:#8995a1;font-size:9px;letter-spacing:1px}.cp-form input,.cp-form select{width:100%;min-width:0;background:#0b0f13;border:1px solid #303b46;color:#f4f6f8;padding:10px;border-radius:5px;font:10px Inter,Arial,sans-serif}.cp-actions{display:flex;gap:9px;flex-wrap:wrap;margin:12px 0}.cp-actions button{cursor:pointer}.cp-actions button:disabled{opacity:.45;cursor:not-allowed}.cp-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-top:14px}.cp-stats>div{background:#171e25;border:1px solid #28313b;border-radius:6px;padding:12px}.cp-stats small,.cp-stats b{display:block}.cp-stats small{font-size:8px;color:#8995a1}.cp-stats b{font:800 22px "Barlow Condensed";margin:7px 0}.cp-hint{font-size:10px;color:#8995a1;line-height:1.7}.cp-leg{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px;background:#171e25;border:1px solid #28313b;border-radius:6px;margin:8px 0}.cp-leg b,.cp-leg small{display:block}.cp-leg small{font-size:9px;color:#8995a1;letter-spacing:0;margin-top:4px}.cp-leg select{background:#0b0f13;border:1px solid #303b46;color:#f4f6f8;padding:7px;border-radius:5px}.cp-remove{border:0;background:none;color:#ff9879;font-size:9px;cursor:pointer}@media(max-width:680px){.cp-form,.cp-stats{grid-template-columns:1fr}.cp-leg{align-items:flex-start;flex-direction:column}}';
 if(!document.getElementById(style.id))document.head.appendChild(style);
})();
const cpOldFlatten=cpFlattenGamelog;
cpFlattenGamelog=function(payload){
 const normalized={...payload};
 const extra=[];
 (payload.seasonTypes||[]).forEach(type=>(type.categories||[]).forEach(category=>{
  const events=category.events;
  if(events&&typeof events==="object"&&!Array.isArray(events))Object.entries(events).forEach(([id,event])=>extra.push({...event,eventId:event.eventId||id}));
 }));
 const base=cpOldFlatten(normalized);
 const merged=new Map(base.map((row,i)=>[String(row.eventId||row.id||row.gameDate||i),row]));
 extra.forEach((row,i)=>merged.set(String(row.eventId||row.id||row.gameDate||("extra-"+i)),row));
 return [...merged.values()];
};


// Sync the Picks page with the same games shown on Overview and Matchups.
let cpScheduleCache=[];
function displayGames(events){
 cpScheduleCache=events||[];
 const areas=prepareGameAreas();
 const html=cpScheduleCache.length?cpScheduleCache.map(createGameCard).join(""):'<div class="cp-empty">No NBA games scheduled for this Philippine date.</div>';
 if(areas.home)areas.home.innerHTML=html;
 if(areas.matchups)areas.matchups.innerHTML=html;
 updateGameDateLabel(cpScheduleCache);
 updateGameCount(cpScheduleCache.length);
 const empty=$("#home .content-grid .panel:last-child .empty");if(empty)empty.remove();
 const notice=$("#matchups .notice");if(notice)notice.remove();
 const badge=$(".sidebar-note strong");if(badge)badge.textContent="SCHEDULE CONNECTED";
 const note=$(".sidebar-note p");if(note)note.textContent="NBA schedule and tip-off times are displayed in Philippine Time (Asia/Manila).";
}
function updateGameCount(count){
 ["#games-today","#gamesToday","#today-games-count","[data-games-count]"].forEach(selector=>document.querySelectorAll(selector).forEach(el=>el.textContent=String(count)));
 const metric=$("#home .metric-grid .metric:nth-child(2)");
 if(metric){const value=metric.querySelector("b"),note=metric.querySelector("span");if(value)value.textContent=String(count);if(note)note.textContent="Games on the Philippine calendar date";}
 const picks=$("#picks-games");
 if(picks)picks.innerHTML=cpScheduleCache.length?cpScheduleCache.map(createGameCard).join(""):'<div class="cp-empty">No games listed for this Philippine date.</div>';
}
document.addEventListener("DOMContentLoaded",()=>{
 const picks=$("#picks");
 if(picks&&!$("#picks-games")){
  const section=document.createElement("article");section.className="panel cp-extra";
  section.innerHTML='<div class="panel-head"><div><small>NBA SLATE · PHILIPPINE TIME</small><h3>Today’s games</h3></div><span class="tiny-tag">ESPN</span></div><div id="picks-games"></div>';
  picks.prepend(section);
 }
 if(cpScheduleCache.length)updateGameCount(cpScheduleCache.length);
});


// Robust page navigation: event delegation supports sidebar, hero and quick-access buttons.
function setupNavigation(){
 const pageIds=["home","picks","props","parlay","matchups","tracker","research"];
 function showPage(name,clicked){
  if(!pageIds.includes(name))return;
  document.querySelectorAll(".page, .page-section").forEach(page=>page.classList.remove("active"));
  const target=document.getElementById(name)||document.querySelector('[data-page-content="'+name+'"]');
  if(target)target.classList.add("active");
  document.querySelectorAll("#nav .nav-link, #nav .nav-item").forEach(item=>{
   item.classList.toggle("active",item.dataset.page===name||item.dataset.target===name);
  });
  const navItem=document.querySelector('#nav [data-page="'+name+'"]');
  if(navItem)navItem.classList.add("active");
  const heading=document.getElementById("heading"),crumb=document.getElementById("crumb");
  const labels={home:"OVERVIEW",picks:"TODAY'S PICKS",props:"PLAYER PROPS",parlay:"PARLAY BUILDER",matchups:"MATCHUPS",tracker:"PICK TRACKER",research:"HIT RATE RESEARCH"};
  if(heading)heading.textContent=labels[name];
  if(crumb)crumb.textContent=labels[name];
  if(clicked&&clicked.matches(".nav-link,.nav-item"))clicked.classList.add("active");
 }
 const root=document;
 root.addEventListener("click",event=>{
  const control=event.target.closest(".nav-link, .nav-item, [data-go], [data-page], [data-target]");
  if(!control)return;
  const name=control.dataset.page||control.dataset.go||control.dataset.target||control.getAttribute("href")?.replace(/^#/,"");
  if(!name||!pageIds.includes(name))return;
  event.preventDefault();
  showPage(name,control);
 });
}


// Normalize browser-local storage before any DOMContentLoaded renderer uses it.
if (!Array.isArray(cpSlip)) cpSlip = [];
if (!Array.isArray(cpHistory)) cpHistory = [];

// --- Final data-integrity pass: robust ESPN log parsing and selectable samples ---
function cpFlattenGamelog(payload) {
  const labels = payload.labels || payload.statNames || payload.names || [];
  const rows = [];
  const addCollection = collection => {
    if (Array.isArray(collection)) collection.forEach(item => {
      if (item && typeof item === "object") rows.push(item);
    });
    else if (collection && typeof collection === "object") {
      Object.entries(collection).forEach(([id, item]) => {
        if (item && typeof item === "object") rows.push({ ...item, eventId: item.eventId || id });
      });
    }
  };
  addCollection(payload.events);
  addCollection(payload.games);
  addCollection(payload.gameLog);
  (payload.seasonTypes || []).forEach(type => (type.categories || []).forEach(category => addCollection(category.events)));

  const unique = new Map();
  rows.forEach((game, index) => {
    const stats = game.stats ?? game.statistics ?? game.values;
    const row = { ...game };
    if (Array.isArray(stats) && Array.isArray(labels)) {
      labels.forEach((label, i) => { if (label) row[label] = stats[i]; });
    } else if (stats && typeof stats === "object") {
      Object.assign(row, stats);
    }
    const key = String(game.eventId || game.id || game.gameId || game.date || game.gameDate || index);
    unique.set(key, row);
  });

  return [...unique.values()].sort((a, b) => {
    const da = Date.parse(a.date || a.gameDate || a.eventDate || "");
    const db = Date.parse(b.date || b.gameDate || b.eventDate || "");
    if (Number.isFinite(da) && Number.isFinite(db)) return db - da;
    return 0;
  });
}

function cpStatValue(row, market) {
  const obj = row.stats && typeof row.stats === "object" && !Array.isArray(row.stats)
    ? { ...row, ...row.stats }
    : row;
  const keys = Object.keys(obj || {});
  const get = names => {
    for (const name of names) {
      const normalized = name.toLowerCase().replace(/[^a-z0-9]/g, "");
      const key = keys.find(k => k.toLowerCase().replace(/[^a-z0-9]/g, "") === normalized);
      if (key === undefined || obj[key] === null || obj[key] === undefined || obj[key] === "") continue;
      const value = Number(obj[key]);
      if (Number.isFinite(value)) return value;
    }
    return null;
  };
  if (market === "pra") {
    const points = get(["points", "pts"]);
    const rebounds = get(["rebounds", "reb", "totalRebounds"]);
    const assists = get(["assists", "ast"]);
    return points === null || rebounds === null || assists === null ? null : points + rebounds + assists;
  }
  const fields = {
    points: ["points", "pts"],
    rebounds: ["rebounds", "reb", "totalRebounds"],
    assists: ["assists", "ast"],
    threes: ["threePointFieldGoalsMade", "threePointersMade", "3pm", "3pt"]
  };
  const result = get(fields[market] || []);
  if (market === "threes" && result === null) {
    for (const key of keys) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!["3pt", "3pm", "threepointfieldgoalsmade", "threepointersmade"].includes(normalized)) continue;
      const raw = String(obj[key] ?? "").trim();
      const madeAttempted = raw.match(/^(\\d+)\\s*[-/]\\s*\\d+$/);
      if (madeAttempted) return Number(madeAttempted[1]);
    }
  }
  return result;
}

function cpEnsureWindowControl() {
  const form = $("#cp-research-tools .cp-form");
  if (!form || $("#cp-window")) return;
  const label = document.createElement("label");
  label.textContent = "GAME SAMPLE";
  const select = document.createElement("select");
  select.id = "cp-window";
  select.innerHTML = '<option value="5">Last 5 games</option><option value="10">Last 10 games</option><option value="20" selected>Last 20 games</option>';
  label.appendChild(select);
  form.appendChild(label);
}

function cpAnalyze() {
  const market = $("#cp-market")?.value;
  const lineText = $("#cp-line")?.value;
  const line = Number(lineText);
  if (!cpSelectedPlayer || !cpLastLog.length) {
    $("#cp-analysis").innerHTML = '<p class="cp-hint">Load a player game log first.</p>';
    return;
  }
  if (!lineText || !Number.isFinite(line)) {
    $("#cp-analysis").innerHTML = '<p class="cp-hint">Enter the current prop line you want to research.</p>';
    return;
  }

  const windowSize = Number($("#cp-window")?.value || 20);
  const allValues = cpLastLog.map(row => cpStatValue(row, market)).filter(value => value !== null && Number.isFinite(value));
  const sample = allValues.slice(0, windowSize);
  if (sample.length < 3) {
    $("#cp-analysis").innerHTML = '<p class="cp-hint">Only ' + sample.length + ' readable results were found. At least 3 are required; no missing stats were counted as zero.</p>';
    return;
  }

  const over = sample.filter(value => value > line).length;
  const under = sample.filter(value => value < line).length;
  const pushes = sample.filter(value => value === line).length;
  const decided = over + under;
  const average = sample.reduce((sum, value) => sum + value, 0) / sample.length;
  const sorted = [...sample].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const overRate = decided ? over / decided * 100 : null;
  const underRate = decided ? under / decided * 100 : null;
  const marketLabel = $("#cp-market").selectedOptions[0]?.textContent || market;

  cpAnalyzed = {
    player: cpSelectedPlayer.name,
    market: marketLabel,
    line,
    hitRate: overRate === null ? "—" : overRate.toFixed(1),
    underRate: underRate === null ? "—" : underRate.toFixed(1),
    average: average.toFixed(1),
    median: median.toFixed(1),
    pushes,
    sample: sample.length,
    window: windowSize,
    result: "PENDING",
    saved: new Date().toISOString()
  };

  $("#cp-analysis").innerHTML =
    '<div class="cp-stats cp-stats-wide">' +
      '<div><small>OVER</small><b>' + (overRate === null ? "—" : overRate.toFixed(1) + "%") + '</b><small>' + over + ' / ' + decided + ' decided</small></div>' +
      '<div><small>UNDER</small><b>' + (underRate === null ? "—" : underRate.toFixed(1) + "%") + '</b><small>' + under + ' / ' + decided + ' decided</small></div>' +
      '<div><small>AVERAGE</small><b>' + average.toFixed(1) + '</b><small>Sample mean</small></div>' +
      '<div><small>MEDIAN</small><b>' + median.toFixed(1) + '</b><small>Middle result</small></div>' +
      '<div><small>PUSHES</small><b>' + pushes + '</b><small>Exactly at line</small></div>' +
    '</div>' +
    '<p class="cp-hint">ESPN game log · ' + sample.length + ' of the latest ' + windowSize + ' readable games. Over/under rates exclude pushes. This is historical description, not a prediction. Verify player availability, role, minutes and the live market line.</p>';
  $("#cp-add").disabled = false;
}

function cpSave() {
  try {
    localStorage.setItem("courtpicks_slip", JSON.stringify(cpSlip));
    localStorage.setItem("courtpicks_history", JSON.stringify(cpHistory));
  } catch (error) {
    console.warn("CourtPicks local save unavailable:", error);
  }
}

function cpRenderSlip() {
  const el = $("#cp-slip");
  if (!el) return;
  el.innerHTML = cpSlip.length ? cpSlip.map((item, index) =>
    '<div class="cp-leg"><div><b>' + cpEscape(item.player) + '</b><small>' +
    cpEscape(item.market) + ' ' + cpEscape(item.line) + ' · Over ' +
    cpEscape(item.hitRate) + '% / Under ' + cpEscape(item.underRate ?? "—") +
    '% · Last ' + cpEscape(item.sample) + ' games</small></div>' +
    '<button class="cp-remove" data-cp-remove="' + index + '">REMOVE</button></div>'
  ).join("") : '<div class="cp-hint">No selections yet. Analyze a player prop to add it here.</div>';
  el.querySelectorAll("[data-cp-remove]").forEach(button => {
    button.onclick = () => {
      cpSlip.splice(Number(button.dataset.cpRemove), 1);
      cpSave();
      cpRenderSlip();
    };
  });
}

function cpRenderHistory() {
  const el = $("#cp-history");
  if (!el) return;
  const wins = cpHistory.filter(item => item.result === "WIN").length;
  const losses = cpHistory.filter(item => item.result === "LOSS").length;
  const pushes = cpHistory.filter(item => item.result === "PUSH").length;
  const settled = wins + losses;
  const cards = $("#tracker .record-grid");
  if (cards) {
    const values = [wins, losses, pushes, settled ? (wins / settled * 100).toFixed(1) + "%" : "—"];
    cards.querySelectorAll("b").forEach((node, index) => { node.textContent = values[index]; });
  }
  const badge = $("#tracker .section-title .status");
  if (badge) badge.textContent = cpHistory.length + " SAVED";
  el.innerHTML = cpHistory.length ? cpHistory.map((item, index) =>
    '<div class="cp-leg"><div><b>' + cpEscape(item.player) + ' · ' + cpEscape(item.market) + ' ' + cpEscape(item.line) +
    '</b><small>Over ' + cpEscape(item.hitRate) + '% · Under ' + cpEscape(item.underRate ?? "—") +
    '% · ' + cpEscape(item.sample) + ' games · ' + new Date(item.saved).toLocaleDateString() +
    '</small></div><select data-cp-result="' + index + '"><option value="PENDING">PENDING</option><option value="WIN">WIN</option><option value="LOSS">LOSS</option><option value="PUSH">PUSH</option></select></div>'
  ).join("") : '<div class="cp-hint">No saved picks yet.</div>';
  el.querySelectorAll("[data-cp-result]").forEach(select => {
    select.value = cpHistory[Number(select.dataset.cpResult)].result || "PENDING";
    select.onchange = () => {
      cpHistory[Number(select.dataset.cpResult)].result = select.value;
      cpSave();
      cpRenderHistory();
    };
  });
}

document.addEventListener("DOMContentLoaded", () => {
  if (!Array.isArray(cpSlip)) cpSlip = [];
  if (!Array.isArray(cpHistory)) cpHistory = [];
  cpEnsureWindowControl();
  const team = $("#cp-team");
  if (team) team.addEventListener("change", () => {
    cpSelectedPlayer = null;
    cpLastLog = [];
    if ($("#cp-analyze")) $("#cp-analyze").disabled = true;
    if ($("#cp-add")) $("#cp-add").disabled = true;
    if ($("#cp-analysis")) $("#cp-analysis").innerHTML = '<p class="cp-hint">Choose a player from the selected team.</p>';
  });
  $("#cp-window")?.addEventListener("change", () => {
    if ($("#cp-add")) $("#cp-add").disabled = true;
    cpAnalyzed = null;
  });
  $("#cp-market")?.addEventListener("change", () => {
    if ($("#cp-add")) $("#cp-add").disabled = true;
    cpAnalyzed = null;
  });
  $("#cp-line")?.addEventListener("input", () => {
    if ($("#cp-add")) $("#cp-add").disabled = true;
    cpAnalyzed = null;
  });
  cpRenderSlip();
  cpRenderHistory();
});


// --- CourtPicks: selectable NBA schedule date (Philippine Time) ---
let cpScheduleDate = dateInZone(new Date(), PHT);
let cpScheduleRequest = 0;

function cpShiftDate(dateKey, amount) {
  const date = new Date(dateKey + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function cpDateControlMarkup() {
  return '<div class="cp-date-control">' +
    '<button type="button" class="cp-date-step" data-cp-date-step="-1" aria-label="Previous day">‹</button>' +
    '<label>VIEW GAMES FOR <input type="date" class="cp-date-input" value="' + cpScheduleDate + '"></label>' +
    '<button type="button" class="cp-date-step" data-cp-date-step="1" aria-label="Next day">›</button>' +
    '<button type="button" class="cp-date-today">TODAY</button>' +
    '</div>';
}

function cpEnsureDateControls() {
  const targets = [
    { area: $("#home-games"), id: "cp-date-home" },
    { area: $("#picks-games"), id: "cp-date-picks" },
    { area: $("#matchup-games"), id: "cp-date-matchups" }
  ];
  targets.forEach(({ area, id }) => {
    if (!area || $("#" + id)) return;
    const control = document.createElement("div");
    control.id = id;
    control.innerHTML = cpDateControlMarkup();
    area.parentNode.insertBefore(control, area);
  });
  cpSyncDateControls();
}

function cpSyncDateControls() {
  document.querySelectorAll(".cp-date-input").forEach(input => {
    input.value = cpScheduleDate;
  });
}

async function cpFetchGamesForDate(dateKey) {
  const keys = [cpShiftDate(dateKey, -1), dateKey, cpShiftDate(dateKey, 1)];
  const batches = await Promise.all(keys.map(async key => {
    const response = await fetch(NBA_API + "?dates=" + key.replaceAll("-", "") + "&limit=100");
    if (!response.ok) throw new Error("Unable to load NBA schedule (" + response.status + ").");
    const data = await response.json();
    return data.events || [];
  }));
  const unique = new Map();
  batches.flat().forEach(event => {
    if (event.id && getPHTGameDate(event.date) === dateKey) unique.set(event.id, event);
  });
  return [...unique.values()].sort((a, b) => new Date(a.date) - new Date(b.date));
}

function cpSetScheduleDate(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
  cpScheduleDate = dateKey;
  cpSyncDateControls();
  cpLoadSelectedDate();
}

async function cpLoadSelectedDate() {
  cpEnsureDateControls();
  const requestId = ++cpScheduleRequest;
  const areas = prepareGameAreas();
  const picksArea = $("#picks-games");
  const loading = '<div class="cp-loading">Loading NBA games for ' + formatDate(cpScheduleDate) + ' (PHT)…</div>';
  [areas.home, areas.matchups, picksArea].filter(Boolean).forEach(area => {
    area.innerHTML = loading;
  });
  try {
    const events = await cpFetchGamesForDate(cpScheduleDate);
    if (requestId !== cpScheduleRequest) return;
    cpScheduleCache = events;
    const cards = events.length
      ? events.map(createGameCard).join("")
      : '<div class="cp-empty">No NBA games scheduled for ' + formatDate(cpScheduleDate) + ' (PHT).</div>';
    [areas.home, areas.matchups, picksArea].filter(Boolean).forEach(area => {
      area.innerHTML = cards;
    });
    const dateElement = $("#date");
    if (dateElement) dateElement.textContent = formatDate(cpScheduleDate) + " PHT";
    updateGameCount(events.length);
    const status = $(".sidebar-note strong");
    if (status) status.textContent = "SCHEDULE CONNECTED";
  } catch (error) {
    if (requestId !== cpScheduleRequest) return;
    console.error("CourtPicks schedule error:", error);
    const message = '<div class="cp-error">NBA schedule feed is temporarily unavailable. Please try again.</div>';
    [areas.home, areas.matchups, picksArea].filter(Boolean).forEach(area => {
      area.innerHTML = message;
    });
  }
}

function loadGames() {
  cpLoadSelectedDate();
}

function cpScheduleControlStyles() {
  if ($("#cp-date-control-styles")) return;
  const style = document.createElement("style");
  style.id = "cp-date-control-styles";
  style.textContent = `
    .cp-date-control{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 10px;padding:7px 9px;background:#11151b;border:1px solid #292f39;border-radius:8px}
    .cp-date-control label{display:flex;align-items:center;gap:7px;color:#aeb6c2;font-size:8px;font-weight:800;letter-spacing:.7px}
    .cp-date-input{background:#0b0f13;color:#f4f6f8;border:1px solid #394452;border-radius:5px;padding:6px 7px;font:600 11px Inter,Arial,sans-serif;color-scheme:dark}
    .cp-date-step,.cp-date-today{background:#202833;color:#f4f6f8;border:1px solid #394452;border-radius:5px;padding:6px 9px;cursor:pointer;font-weight:800}
    .cp-date-step{font-size:14px;line-height:1}
    .cp-date-today{font-size:8px;letter-spacing:.5px}
    .cp-date-step:hover,.cp-date-today:hover{border-color:#f28a35;color:#ffad65}
    @media(max-width:520px){.cp-date-control label{width:100%;justify-content:space-between}.cp-date-input{flex:1;min-width:0}}
  `;
  document.head.appendChild(style);
}

document.addEventListener("DOMContentLoaded", () => {
  cpScheduleControlStyles();
  cpEnsureDateControls();
  cpLoadSelectedDate();
  document.addEventListener("change", event => {
    if (event.target.matches(".cp-date-input")) cpSetScheduleDate(event.target.value);
  });
  document.addEventListener("click", event => {
    const step = event.target.closest("[data-cp-date-step]");
    if (step) {
      cpSetScheduleDate(cpShiftDate(cpScheduleDate, Number(step.dataset.cpDateStep)));
      return;
    }
    if (event.target.closest(".cp-date-today")) {
      cpSetScheduleDate(dateInZone(new Date(), PHT));
    }
  });
});
