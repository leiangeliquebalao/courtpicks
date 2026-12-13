
const $ = s => document.querySelector(s);

const API_URL = 'https://courtpicks-api.leiangeliquebalao.workers.dev/';
const TIME_ZONE = 'Asia/Manila';

const labels = {
  home: 'OVERVIEW',
  picks: "TODAY'S PICKS",
  props: 'PLAYER PROPS',
  parlay: 'PARLAY BUILDER',
  matchups: 'MATCHUPS',
  tracker: 'PICK TRACKER',
  research: 'HIT RATE RESEARCH'
};

// NAVIGATION
function openPage(id) {
  document.querySelectorAll('.page').forEach(p => {
    p.classList.toggle('active', p.id === id);
  });

  document.querySelectorAll('.nav-link').forEach(b => {
    b.classList.toggle('active', b.dataset.page === id);
  });

  $('#heading').textContent = labels[id] || 'OVERVIEW';
  $('#crumb').textContent = labels[id] || 'OVERVIEW';

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('#nav').addEventListener('click', e => {
  const button = e.target.closest('[data-page]');
  if (button) openPage(button.dataset.page);
});

document.querySelectorAll('[data-go]').forEach(button => {
  button.addEventListener('click', () => openPage(button.dataset.go));
});

// PHILIPPINE DATE
function getPHTDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const get = type => parts.find(p => p.type === type).value;

  return `${get('year')}-${get('month')}-${get('day')}`;
}

function shiftDate(dateString, days) {
  const date = new Date(`${dateString}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function getGameDate(game) {
  const value = game.date || game.start_time || game.datetime;

  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return getPHTDate(date);
}

// DISPLAY FORMATTING
function formatGameTime(game) {
  const value = game.date || game.start_time || game.datetime;

  if (!value) return 'Time unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Time unavailable';

  return new Intl.DateTimeFormat('en-PH', {
    timeZone: TIME_ZONE,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).format(date) + ' PHT';
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function teamName(team) {
  if (typeof team === 'string') return team;

  if (team && typeof team === 'object') {
    return team.abbreviation ||
      team.name ||
      team.full_name ||
      'Team';
  }

  return 'Team';
}

function getScore(game, side) {
  const value = side === 'home'
    ? (game.home_team_score ?? game.home_score)
    : (game.away_team_score ?? game.away_score);

  return value;
}

function getStatus(game) {
  const status = String(game.status || 'Scheduled');

  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

// GAME CARD
function gameCard(game) {
  const home = teamName(game.home_team);
  const away = teamName(game.away_team);

  const homeScore = getScore(game, 'home');
  const awayScore = getScore(game, 'away');

  const hasScores =
    homeScore !== null &&
    homeScore !== undefined &&
    awayScore !== null &&
    awayScore !== undefined;

  const scoreDisplay = hasScores
    ? `<div class="cp-score">${escapeHTML(awayScore)} - ${escapeHTML(homeScore)}</div>`
    : `<div class="cp-vs">VS</div>`;

  return `
    <article class="cp-game">
      <div class="cp-game-top">
        <span>${escapeHTML(getStatus(game))}</span>
        <span>${escapeHTML(formatGameTime(game))}</span>
      </div>

      <div class="cp-teams">
        <div class="cp-team">
          <b>${escapeHTML(away)}</b>
          <small>AWAY</small>
        </div>

        ${scoreDisplay}

        <div class="cp-team">
          <b>${escapeHTML(home)}</b>
          <small>HOME</small>
        </div>
      </div>
    </article>
  `;
}

// GAME CARD DESIGN
function addGameStyles() {
  if ($('#cp-game-styles')) return;

  const style = document.createElement('style');
  style.id = 'cp-game-styles';

  style.textContent = `
    .cp-game-list {
      display: grid;
      gap: 10px;
    }

    .cp-game {
      background: #171e25;
      border: 1px solid #2b3540;
      border-radius: 7px;
      padding: 13px;
    }

    .cp-game-top {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      color: #8995a1;
      font-size: 9px;
      margin-bottom: 15px;
    }

    .cp-game-top span:first-child {
      color: #ff743b;
      font-weight: 800;
      text-transform: uppercase;
    }

    .cp-teams {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 10px;
      text-align: center;
    }

    .cp-team b {
      display: block;
      font: 800 17px 'Barlow Condensed';
      color: #f4f6f8;
      overflow-wrap: anywhere;
    }

    .cp-team small {
      display: block;
      color: #8995a1;
      font-size: 8px;
      margin-top: 4px;
    }

    .cp-vs,
    .cp-score {
      color: #ff743b;
      font: 800 16px 'Barlow Condensed';
    }

    .cp-error,
    .cp-loading {
      padding: 24px 12px;
      text-align: center;
      color: #8995a1;
      font-size: 10px;
      line-height: 1.7;
    }
  `;

  document.head.appendChild(style);
}

// PREPARE GAME AREAS
function prepareGameAreas() {
  const homePanel = $('#home .content-grid .panel:nth-child(2)');
  const matchupSection = $('#matchups');

  if (homePanel && !$('#home-games')) {
    const oldEmpty = homePanel.querySelector('.empty');
    if (oldEmpty) oldEmpty.remove();

    const container = document.createElement('div');
    container.id = 'home-games';
    homePanel.appendChild(container);
  }

  if (matchupSection && !$('#matchup-games')) {
    const oldNotice = matchupSection.querySelector('.notice');
    if (oldNotice) oldNotice.remove();

    const container = document.createElement('div');
    container.id = 'matchup-games';
    matchupSection.appendChild(container);
  }
}

function setLoading() {
  prepareGameAreas();

  const loading = '<div class="cp-loading">Loading NBA games...</div>';

  if ($('#home-games')) {
    $('#home-games').innerHTML = loading;
  }

  if ($('#matchup-games')) {
    $('#matchup-games').innerHTML = loading;
  }
}

// SHOW GAMES
function showGames(games) {
  prepareGameAreas();

  const home = $('#home-games');
  const matchups = $('#matchup-games');

  if (!games.length) {
    const empty = `
      <div class="cp-error">
        No NBA games scheduled for this Philippine date.
        <br>Check again later for schedule updates.
      </div>
    `;

    if (home) home.innerHTML = empty;
    if (matchups) matchups.innerHTML = empty;

  } else {
    const cards = games.map(gameCard).join('');

    if (home) {
      home.innerHTML = `<div class="cp-game-list">${cards}</div>`;
    }

    if (matchups) {
      matchups.innerHTML = `
        <div class="cp-game-list">${cards}</div>
        <p class="disclaimer">
          Game dates and tip-off times are displayed in Philippine Time (PHT).
          Scores appear when provided by the data source.
        </p>
      `;
    }
  }

  const count = $('.metric-grid .metric:nth-child(2) b');
  const countText = $('.metric-grid .metric:nth-child(2) span');

  if (count) count.textContent = games.length;
  if (countText) countText.textContent = 'Games on Philippine date';
}

// CONNECTION STATUS
function setConnection(connected, message) {
  const status = $('.sidebar-note strong');
  const description = $('.sidebar-note p');
  const pulse = $('.pulse');

  if (status) {
    status.textContent = connected
      ? 'NBA API CONNECTED'
      : 'API CONNECTION ERROR';

    status.style.color = connected ? '#b9ef70' : '#ffb45c';
  }

  if (description) description.textContent = message;

  if (pulse) {
    pulse.style.background = connected ? '#b9ef70' : '#e6a34c';
  }

  document.querySelectorAll('.status').forEach(element => {
    if (element.closest('#home') || element.closest('#matchups')) {
      element.textContent = connected
        ? 'NBA FEED CONNECTED'
        : 'FEED UNAVAILABLE';
    }
  });
}

// FETCH NBA GAMES
async function fetchGamesForDate(date) {
  const url = `${API_URL}?date=${encodeURIComponent(date)}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`API returned ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error('Unexpected API response');
  }

  return data;
}

async function loadGames() {
  addGameStyles();
  setLoading();

  try {
    const phtToday = getPHTDate();

    // A Philippine day may overlap two US calendar dates.
    const apiDates = [
      shiftDate(phtToday, -1),
      phtToday
    ];

    const results = await Promise.all(
      apiDates.map(fetchGamesForDate)
    );

    const uniqueGames = new Map();

    results.flat().forEach(game => {
      const key = game.game_id ||
        game.id ||
        `${teamName(game.away_team)}-${teamName(game.home_team)}-${game.date || game.start_time || game.datetime}`;

      uniqueGames.set(key, game);
    });

    // Keep only games whose actual start date is today in the Philippines.
    const games = [...uniqueGames.values()]
      .filter(game => getGameDate(game) === phtToday)
      .sort((a, b) => {
        const dateA = new Date(a.date || a.start_time || a.datetime);
        const dateB = new Date(b.date || b.start_time || b.datetime);
        return dateA - dateB;
      });

    showGames(games);

    setConnection(
      true,
      `NBA schedule connected. Showing games for ${phtToday} Philippine time.`
    );

    console.log('CourtPicks PHT date:', phtToday);
    console.log('CourtPicks games:', games);

  } catch (error) {
    console.error('CourtPicks NBA API:', error);

    const errorHTML = `
      <div class="cp-error">
        Unable to load NBA games right now.
        <br>Please check your internet connection or try again later.
      </div>
    `;

    prepareGameAreas();

    if ($('#home-games')) $('#home-games').innerHTML = errorHTML;
    if ($('#matchup-games')) $('#matchup-games').innerHTML = errorHTML;

    setConnection(
      false,
      'Could not retrieve NBA schedule. Retrying automatically.'
    );
  }
}

// DATE DISPLAY
$('#date').textContent =
  new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeZone: TIME_ZONE
  }).format(new Date()) + ' · PHT';

// CLEAR PARLAY SLIP
$('#clear-slip').addEventListener('click', () => {
  $('#slip').innerHTML = `
    <div>＋</div>
    <b>Your slip is empty</b>
    <p>Add picks here after live markets are connected.</p>
  `;
});

// START
loadGames();

// REFRESH EVERY FIVE MINUTES
setInterval(loadGames, 5 * 60 * 1000);
