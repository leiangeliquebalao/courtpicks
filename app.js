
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
 $("#cp-clear-slip")?.addEventListener("click",()=>{cpSlip=[];cpSave();cpRenderSlip();},{once:true});
}
function cpRenderHistory(){
 const el=$("#cp-history");if(!el)return;
 const wins=cpHistory.filter(x=>x.result==="WIN").length,losses=cpHistory.filter(x=>x.result==="LOSS").length,pushes=cpHistory.filter(x=>x.result==="PUSH").length,settled=wins+losses;
 const cards=$("#tracker .record-grid");
 if(cards){const vals=[wins,losses,pushes,settled?(wins/settled*100).toFixed(1)+"%":"—"];cards.querySelectorAll("b").forEach((b,i)=>b.textContent=vals[i]);}
 const badge=$("#tracker .section-title .status");if(badge)badge.textContent=cpHistory.length+" SAVED";
 el.innerHTML=cpHistory.length?cpHistory.map((x,i)=>'<div class="cp-leg"><div><b>'+x.player+' · '+x.market+' '+x.line+'</b><small>'+x.hitRate+'% sample hit rate · '+new Date(x.saved).toLocaleDateString()+'</small></div><select data-cp-result="'+i+'"><option value="PENDING">PENDING</option><option value="WIN">WIN</option><option value="LOSS">LOSS</option><option value="PUSH">PUSH</option></select></div>').join(""):'<div class="cp-hint">No saved picks yet.</div>';
 el.querySelectorAll("[data-cp-result]").forEach(s=>{s.value=cpHistory[Number(s.dataset.cpResult)].result;s.onchange=()=>{cpHistory[Number(s.dataset.cpResult)].result=s.value;cpSave();cpRenderHistory();};});
 $("#cp-clear-history")?.addEventListener("click",()=>{if(confirm("Clear all locally saved pick history?")){cpHistory=[];cpSave();cpRenderHistory();}},{once:true});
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
 $("#cp-analyze")?.addEventListener("click",cpAnalyze);
 $("#cp-add")?.addEventListener("click",()=>{if(!cpAnalyzed)return;const item={...cpAnalyzed,result:"PENDING",saved:new Date().toISOString()};cpSlip.push(item);cpHistory.push(item);cpSave();cpRenderSlip();cpRenderHistory();$("#cp-add").disabled=true;});
 $("#cp-clear-slip")?.addEventListener("click",()=>{cpSlip=[];cpSave();cpRenderSlip();});
 $("#cp-clear-history")?.addEventListener("click",()=>{if(confirm("Clear all locally saved pick history?")){cpHistory=[];cpSave();cpRenderHistory();}});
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
