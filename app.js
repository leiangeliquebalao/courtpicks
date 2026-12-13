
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
