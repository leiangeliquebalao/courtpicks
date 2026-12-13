# CourtPicks

NBA schedule, player-prop research, parlay planning, and pick tracking.

## Current features

- NBA schedule, scores, game status, and tip-off times displayed in **Asia/Manila (PHT)**.
- Schedule is refreshed every five minutes.
- Overview, Today's Picks, and Matchups use the same Philippine-calendar slate.
- Player research loads team rosters and player game logs from ESPN's public, undocumented endpoints when available.
- Prop research supports last 5, 10, or 20 readable games and calculates over/under hit rates, average, median, and pushes for Points, Rebounds, Assists, 3-pointers made, and PRA.
- Over/under hit rates exclude pushes from the denominator; missing or unreadable stats are not treated as zero.
- Parlay slip and pick history are saved in the current browser with localStorage.
- Pick outcomes can be marked Pending, Win, Loss, or Push.

## Data sources and limitations

- Schedule, rosters, and game logs: ESPN public endpoints. These endpoints are undocumented and can change, rate-limit requests, or become unavailable. The app shows a fallback rather than fabricating data.
- Odds and player-prop market lines: not connected. Enter the current line from a source you trust.
- Automated betting recommendations: intentionally not enabled until a reliable market-line source, player availability/injury context, and validated stat parsing are available.
- Saved slips and tracker history are browser-local; they are not synced across devices or browsers.
- CourtPicks is an independent research tool, not a sportsbook. Historical hit rates are descriptive and do not predict or guarantee future outcomes.

## Deployment

The repository now includes `wrangler.toml` and a GitHub Actions workflow at `.github/workflows/deploy.yml`. It deploys the static site to the Cloudflare Worker named `courtpicks` whenever files are pushed to `main`, or when the workflow is started manually.

Before the first deployment, add these two GitHub repository Actions secrets under **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with permission to edit Workers Scripts and read the account.
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID that owns the `courtpicks` Worker.

Then open **Actions → Deploy CourtPicks to Cloudflare Workers → Run workflow**. A successful green run is the confirmation that deployment completed. The public `workers.dev` URL is not considered updated until that run succeeds.

This project is a static HTML/CSS/JavaScript site. No server-side database or account system is included.

## Development

Open `index.html` through a local static web server for testing. The page uses `styles.css` and `app.js`.
