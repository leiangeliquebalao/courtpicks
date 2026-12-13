# CourtPicks

NBA schedule, player-prop research, parlay planning, and pick tracking.

## Current features

- NBA schedule, scores, game status, and tip-off times displayed in **Asia/Manila (PHT)**.
- Schedule is refreshed every five minutes.
- Overview, Today's Picks, and Matchups use the same Philippine-calendar slate.
- Player research loads team rosters and player game logs from ESPN's public, undocumented endpoints when available.
- Prop research calculates last-20-game average, over hit rate, and pushes for Points, Rebounds, Assists, 3-pointers made, and PRA.
- Hit rate excludes pushes from the denominator.
- Parlay slip and pick history are saved in the current browser with localStorage.
- Pick outcomes can be marked Pending, Win, Loss, or Push.

## Data sources and limitations

- Schedule, rosters, and game logs: ESPN public endpoints. These endpoints are undocumented and can change, rate-limit requests, or become unavailable. The app shows a fallback rather than fabricating data.
- Odds and player-prop market lines: not connected. Enter the current line from a source you trust.
- Automated betting recommendations: intentionally not enabled until a reliable market-line source, player availability/injury context, and validated stat parsing are available.
- Saved slips and tracker history are browser-local; they are not synced across devices or browsers.
- CourtPicks is an independent research tool, not a sportsbook. Historical hit rates are descriptive and do not predict or guarantee future outcomes.

## Deployment

This repository contains a static HTML/CSS/JavaScript site. The current repository does not include a Cloudflare deployment workflow or Wrangler configuration. A GitHub commit alone therefore does **not** prove that the public Workers site has been redeployed. Deploy the updated repository contents through the Cloudflare Workers/Assets project configured for this site.

## Development

Open `index.html` through a local static web server for testing. The page uses `styles.css` and `app.js`.
