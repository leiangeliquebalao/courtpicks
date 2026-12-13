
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

function openPage(id) {
  document.querySelectorAll('.page').forEach(p =>
    p.classList.toggle('active', p.id === id)
  );

  document.querySelectorAll('.nav-link').forEach(b =>
    b.classList.toggle('active', b.dataset.page === id)
  );

  $('#heading').textContent = labels[id] || 'OVERVIEW';
  $('#crumb').textContent = labels[id] || 'OVERVIEW';

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('#nav').addEventListener('click', e => {
  const b = e.target.closest('[data-page]');
  if (b) openPage(b.dataset.page);
});

document.querySelectorAll('[data-go]').forEach(b =>
  b.addEventListener('click', () => openPage(b.dataset.go))
);

function getPHTDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const part = type => parts.find(p => p.type === type).value;

  return `${part('year')}-${part('month')}-${part('day')}`;
}

function formatGameTime(date) {
  if (!date) return 'Time unavailable';

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return 'Time unavailable';

  return new Intl.DateTimeFormat('en-PH', {
    timeZone: TIME_ZONE,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).format(parsed) + ' PHT';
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
    return team.abbreviation || team.name || team.full_name || 'Team';
  }
  return 'Team';
}

function gameStatus(game) {
  const status = String(game.status || 'Scheduled');

  return status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function gameCard(game) {
  const home = teamName(game.home_team);
  const away = teamName(game.away_team);

  const hasScores =
    game.home_team_score !== null &&
    game.home_team_score !== undefined &&
    game.away_team_score !== null &&
    game.away_team_score !== undefined;

  const scores = hasScores
    ? `<div class="cp-score">${escapeHTML(game.away_team_score)} - ${escapeHTML(game.home_team_score)}</div>`
    : `<div class="cp-vs">VS</div>`;

  return `
    <article class="cp-game">
      <div class="cp-game-top">
        <span>${escapeHTML(gameStatus(game))}</span>
        <span>${escapeHTML(formatGameTime(game.date))}</span>
      </div>
      <div class="cp-teams">
        <div class="cp-team">
          <b>${escapeHTML(away)}</b>
          <small>AWAY</small>
        </div>
        ${scores}
        <div class="cp-team">
          <b>${escapeHTML(home)}</b>
          <small>HOME</small>
        </div>
      </div>
    </article>
  `;
}

function addGameStyles() {
  if ($('#cp-game-styles')) return;

  const style = document.createElement('style');
  style.id = 'cp-game-styles';

  style.textContent = `
    .cp-game-list {
      display:grid;
      gap:10px;
    }
    .cp-game {
      background:#171e25;
      border:1px solid #2b3540;
      border-radius:7px;
      padding:13px;
    }
    .cp-game-top {
      display:flex;
      justify-content:space-between;
      gap:8px;
      color:#8995a1;
      font-size:9px;
      margin-bottom:15px;
    }
    .cp-game-top span:first-child {
      color:#ff743b;
      font-weight:800;
      text-transform:uppercase;
    }
    .cp-teams {
      display:grid;
      grid-template-columns:1fr auto 1fr;
      align-items:center;
      gap:10px;
      text-align:center;
    }
    .cp-team b {
      display:block;
      font:800 17px 'Barlow Condensed';
      color:#f4f6f8;
      overflow-wrap:anywhere;
    }
    .cp-team small {
      display:block;
      color:#8995a1;
      font-size:8px;
      margin-top:4px;
    }
    .cp-vs,.cp-score {
      color:#ff743b;
      font:800 16px 'Barlow Condensed';
    }
    .cp-error {
      padding:20px;
      text-align:center;
      color:#8995a1;
      font-size:10px;
      line-height:1.7;
    }
    .cp-loading {
      padding:25px 10px;
      text-align:center;
      color:#8995a1;
      font-size:10px;
    }
  `;

  document.head.appendChild(style);
}

function setLoading() {
  const loading = '<div class="cp-loading">Loading NBA games...</div>';

  const home = $('#home .content-grid .panel:nth-child(2) .empty');
  if (home) home.outerHTML = `<div id="home-games">${loading}</div>`;

  const matchup = $('#matchups .notice');
  if (matchup) matchup.outerHTML = `<div id="matchup-games">${loading}</div>`;
}

function showGames(games) {
  const home = $('#home-games');
  const matchups = $('#matchup-games');

  if (!games.length) {
    const empty = `
      <div class="cp-error">
        No games returned for this Philippine calendar date.
        <br>Check again later for the updated schedule.
      </div>
    `;

    if (home) home.innerHTML = empty;
    if (matchups) matchups.innerHTML = empty;
    return;
  }

  const cards = games.map(gameCard).join('');

  if (home) {
    home.innerHTML = `<div class="cp-game-list">${cards}</div>`;
  }

  if (matchups) {
    matchups.innerHTML = `
      <div class="cp-game-list">${cards}</div>
      <p class="disclaimer">Game times are displayed in Philippine Time (PHT). Scores appear when provided by the data source.</p>
    `;
  }

  const count = $('.metric-grid .metric:nth-child(2) b');
  const countText = $('.metric-grid .metric:nth-child(2) span');

  if (count) count.textContent = games.length;
  if (countText) countText.textContent = 'Games returned by NBA feed';
}

function setConnection(connected, message) {
  const status = $('.sidebar-note strong');
  const description = $('.sidebar-note p');
  const pulse = $('.pulse');

  if (status) {
    status.textContent = connected ? 'NBA API CONNECTED' : 'API CONNECTION ERROR';
    status.style.color = connected ? '#b9ef70' : '#ffb45c';
  }

  if (description) description.textContent = message;
  if (pulse) pulse.style.background = connected ? '#b9ef70' : '#e6a34c';

  document.querySelectorAll('.status').forEach(el => {
    if (el.closest('#home') || el.closest('#matchups')) {
      el.textContent = connected ? 'NBA FEED CONNECTED' : 'FEED UNAVAILABLE';
    }
  });
}

async function loadGames() {
  addGameStyles();

  const home = $('#home-games');
  const matchups = $('#matchup-games');

  if (!home || !matchups) {
    setLoading();
  } else {
    home.innerHTML = '<div class="cp-loading">Updating NBA games...</div>';
    matchups.innerHTML = '<div class="cp-loading">Updating NBA games...</div>';
  }

  try {
    const date = getPHTDate();
    const response = await fetch(`${API_URL}?date=${encodeURIComponent(date)}`);

    if (!response.ok) {
      throw new Error(`API returned ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error('Unexpected API response');
    }

    showGames(data);
    setConnection(true, 'NBA schedule feed is connected. Game information refreshes automatically.');

  } catch (error) {
    console.error('CourtPicks NBA API:', error);

    const errorHTML = `
      <div class="cp-error">
        Unable to load NBA games right now.
        <br>Please check your internet connection or try again later.
      </div>
    `;

    if ($('#home-games')) $('#home-games').innerHTML = errorHTML;
    if ($('#matchup-games')) $('#matchup-games').innerHTML = errorHTML;

    setConnection(false, 'Could not retrieve NBA schedule. Retrying automatically.');
  }
}

$('#date').textContent =
  new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeZone: TIME_ZONE
  }).format(new Date()) + ' · PHT';

$('#clear-slip').addEventListener('click', () => {
  $('#slip').innerHTML = `
    <div>＋</div>
    <b>Your slip is empty</b>
    <p>Add picks here after live markets are connected.</p>
  `;
});

loadGames();
setInterval(loadGames, 5 * 60 * 1000);
