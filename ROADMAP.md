# QB Passing Game — Roadmap

## Completed
### Milestone 1: MVP & Core Defense
- Minimalist top-down HTML5 `<canvas>` passing game (`53.33 × 40` yd field, 3D parabolic ball physics, elevation scaling, ground shadow).
- Main menu (`QB Passing Game`) with **Easy / Medium / Hard** difficulties and custom turn count.
- 7-play playbook mixing 3-WR, 4-WR, and Tight End formations.
- Coverage reads (Green / Yellow / Red) with `X` defenders, `BLITZ!!` plays on Hard, interceptions (`-250` pts), and pass knockdowns.

### Milestone 2: Core Feel, Realistic Defense & Presentation
- Realistic coverage distribution caps & safety depth (preventing unrealistic all-red stacked lines).
- **Press / Bump-and-Run** at the LOS (`50%` jam delay vs. `50%` missed bump giving extra separation).
- **Throw Velocity / Loft Control** (Quick click = Bullet pass, Hold & release = Touch/Lob pass).
- Procedural **Web Audio SFX** with HUD mute toggle.
- **Throw Arc Replay Ghost** & impact ring on turn result.
- **Timing & Accuracy Callout Badges** (`PERFECT DIME!`, `DEEP BOMB!`, `THREADED THE NEEDLE!`, `BEAT THE BLITZ!`, `BEAT THE PRESS!`).
- Subtle **screen shake & edge flash** on high-impact plays.
- **Keyboard shortcuts** (`Space`/`Enter`, `Esc`, `R`), **live aiming yardage preview**, and **end-of-session stats & QB Grade**.

### Milestone 3: Audibles, Weather & Dynamic Camera
- **Pre-Snap Audible:** Switch to a fresh play pre-snap (`A` key or HUD button).
- **Weather / Wind Modifier:** **OFF**, **WIND**, and **TORRENTIAL** modes with consistent session direction, play-to-play gusts, curved wind drift physics, and **`+10` bonus points per mph**.
- **Dynamic Throw-Tracking Camera:** Smoothly tracks and zooms (`1.0x → 1.6x`) into the throw landing zone, revealing color-coded receiver catch ranges and defender contest/interception zones.

### Milestone 4: Game Modes & Tactical Mechanics
- **2-Minute Drill (Arcade Mode):** `2:00` live clock with **4 downs / 10 yards** (yellow first-down line, `1ST & 10` / `GOAL` HUD & center-screen pre-snap watermark); moving Line of Scrimmage starting from `OWN 20` (with QB spotted between hashes on completions), visible End Zone & **Touchdowns (`+2,500` bonus pts)** that restart a fresh drive with remaining time, **Same-Personnel Hurry-Up Hustle** (in-bounds catches keep the same formation, match WR→WR / TE→TE, smoothly scroll the field, and fast-forward players + clock at `2.4x`), sideline clock stops, **`-5 yd` & `-10s` sack penalties**, running-clock HUD pulse, and **sudden-death turnovers** (interceptions or running out of downs immediately end the game).
- **Practice / Lab Mode:** Unlimited reps with formation-grouped play selector and coverage lock (`AUTO`, `ALL GREEN`, `ALL YELLOW`, `ALL RED`, `PRESS`).
- **Pump Fake (Right-Click):** Once per play; freezes defenders (`0.42s`) to create separation with a `0.22s` throw-recovery delay.
- **Camera, Catch-Zone & UX Polish:** Stronger dynamic broadcast zoom (`2.15x` in flight / `2.35x` on impact), 3-tier concentric placement-quality rings around receivers (**Green** sweet spot, **Yellow** mid zone, **Red** outer halo), color-coded `GREEN / YELLOW / RED ZONE` result badge, **Fullscreen toggle** (`FULLSCREEN` button / `F` key), and **Fading Play Lines** startup toggle (`ALWAYS ON` vs. `FADE AFTER 1S`).
- **Expanded 32-Play Playbook & Red-Zone Route Adaptation:** Dedicated `js/playbook.js` with **8 distinct plays per formation** (`3 WR`, `3 WR • 1 TE`, `4 WR`, `2 WR • 2 TE`) plus dynamic red-zone route adaptation that pauses deep routes at the back of the end zone before breaking laterally along the back line or working back toward the QB inside the end zone.
- **4-Tier Difficulty & Deep-Ball Player Reactions:**
  - Difficulties shifted to **`NO DEFENSE`**, **`EASY`**, **`MEDIUM`**, and new **`HARD`** (~`5%` Green, `55%` Yellow, `40%` Red, `4.0s` pocket timer, `50%` blitz with `2.5s` timer and no guaranteed open read).
  - Throws `≥ 15 yds` trigger ball tracking after `10 yds` in the air on off-target throws or short deep balls that would be overrun: minimal turns (`≤ 45°`) take a light `0.25x` tracking penalty, while sharp full-speed turns (`> 45°`) take a `3.5x` adjustment penalty + braking plant pause (planned route turns keep the normal `1.0x` penalty).
  - Defenders have a `25%` chance to notice and track the optimal landing spot; leverage-based collision separation prevents receivers from pushing adjusting defenders off the spot, and overlapping adjustments require catch accuracy `> 400` (moving) or `> 475` (stopped) or else result in `PASS KNOCKED DOWN!`.

### Hosted on GitHub Pages
- Initialized Git repository on `main`, added `README.md`, and pushed to [hilldoGit/qbGame](https://github.com/hilldoGit/qbGame).
- Enabled **GitHub Pages** (`main / (root)`) — live at [hilldogit.github.io/qbGame](https://hilldogit.github.io/qbGame/).

---

## Upcoming

### Milestone 5: Roguelite Drive Mode & Roster Progression
- **Drive Mode:** Full 4-down football rules starting from your own 20-yard line; move the LOS downfield for first downs and score Touchdowns.
- **Roguelite Campaign:** Face progressively tougher opposing defenses each game/round.
- **Custom Roster & Upgrades:** Spend earned points between games to upgrade individual QB (`throwSpeed`, read speed) and WR/TE (`speed`, `agility`, `catch`, press release) attributes, plus choose team archetypes.

### Season Mode (Design Spec)
- **League Identity — 16-Team Midwest League:**
  - **2 Conferences, 4 Divisions (4 teams each), 4 Domes (1 per division):**
    - *Great Lakes — Lakeshore:* **Chicago Deep Dishes**, **Milwaukee Curds**, **Detroit Potholes** *(Dome)*, **Cleveland Pierogies**
    - *Great Lakes — Northwoods:* **Twin Cities Hotdish** *(Dome)*, **Fargo Parkas**, **Duluth Foghorns**, **Green Bay Brats**
    - *Heartland — Crossroads:* **Indy Tenderloins** *(Dome)*, **Cincinnati Chili**, **Columbus Orange Barrels**, **Peoria Tractors**
    - *Heartland — Prairie:* **St. Louis Toasted Ravs** *(Dome)*, **Kansas City Burnt Ends**, **Des Moines Butter Cows**, **Wichita Twisters**
  - **Logos & Theming:** Fierce-but-cute, merchandiseable mascot logos for each team's namesake item; used for minimal stadium theming, standings, and head-to-head matchup graphics.
- **Season Setup & Multi-Slot Persistence:**
  - **Multiple save slots** in `localStorage`, each with its own **Trophy Case** (records & Superb Owl championships).
  - User chooses team, difficulty, **quarter length** (e.g. `5 / 10 / 15` min, default `10:00` — applied to both user games and CPU-vs-CPU sims so stats stay proportional), and **Snake Draft vs. Randomized Rosters**.
- **Optional 8-Round Snake Draft & Rating Variance:**
  - **8 draftable position groups** (`QB`, `RB`, `Receivers (WR/TE)`, `OL`, `DL`, `LB`, `CB`, `S`); **Kickers** are identical for all teams.
  - **Weighted Variance Draw:** Each pick draws from the remaining 16 ranked tiers with geometric falloff (`~50%` best available, `~25%` 2nd, `~12.5%` 3rd, tapering down with a small bust tail).
  - **Live Reveal & Draft Grade:** True rank/tier and **STEAL / BUST** callouts reveal immediately on pick; CPU picks auto-advance quickly (with **Auto-Draft Rest** option), followed by a **Post-Draft Grade & Power Ranking** screen (with a quick Re-Draft option).
- **Gameplay Modifiers & Seasonal Weather:**
  - Built directly on the existing **Full Game** engine with a strong team-identity swing (`~20–30%` spread from `#1` to `#16`, subtle between close ranks):
    - **QB:** Throw velocity, minor target forgiveness/penalty, minor fumble penalty for low ranks, plus a **throwing vs. scramble speed archetype tradeoff** (true elite dual-threat unicorns are rare even at the top).
    - **RB:** Run yards/carry, breakaway chance, fumble safety.
    - **Receivers (WR/TE):** Route speed, press-release rate, catch sweet-spot/YAC boost.
    - **OL:** Longer pocket/sack timer, run-blocking boost.
    - **DL / LB / CB / S:** Opponent's defensive groups modify the on-field defense you face; your drafted defensive groups directly modify the CPU offensive drive simulator (`fullgame.js`).
  - **Seasonal Midwest Weather:** Mirrors an NFL season — calmer early (Weeks 1–5), breezier mid-season, and higher chance of windy/torrential games late in the season & playoffs (making the 4 domes a real advantage). Wind also affects CPU sims.
- **Full-League Schedule (16 Weeks):**
  - Generated for all 16 teams at season start (every team plays once/week): **6 games** vs. same division (1H/1A each), **4 games** vs. other conference division (2H/2A), **6 games** vs. 6 of 8 other-conference teams (3H/3A).
  - **Final 3 weeks** are all same-division games; max **2 Home or 2 Away games in a row**.
  - Regular-season games can end in a **tie after 1 OT** (NFL-style).
- **Playoffs & Superb Owl (Santa Fe):**
  - **12 teams qualify** (top 6 per conference; 2 division winners per conference get a **First-Round Bye**).
  - **Tiebreakers:** Head-to-head record, then point differential.
  - **NFL Re-Seeding & Hosting:** Higher seed hosts (stadium theming + dome/weather); after Round 1, lowest remaining seed plays `#1`.
  - **3 conference rounds** lead to the **Superb Owl** championship at a neutral site in **Santa Fe**.
- **Weekly Wrap-Up, Stats & Season Hub:**
  - **Weekly Wrap-Up:** Quick, skippable post-game summary showing all 7 CPU scores + top weekly stat highlights.
  - **Season Hub:** Head-to-head next-game preview, **Schedule**, **Standings**, **Stats** (user team details + league rankings across QB pass/rush/TO, RB rush/TO, Receiving catches/yds/YAC/TO, Defense TO/yds allowed/pts allowed, Kicking), **Trophy Case**, and **Save & Exit**.
- **Post-v1 Idea:**
  - Mid-season mini-games/drills to upgrade specific position groups throughout the season.

### Shared Online Season (Multiplayer Roadmap)
- **Architecture:** Keep the static HTML/JS frontend on GitHub Pages and add a free lightweight cloud backend (**Supabase** Postgres + Realtime or **Firebase Firestore**) accessed directly from the browser.
- **Core Loop (Async Shared Midwest League):**
  - **Create / Join via League Code:** 6-character code (e.g. `CURDS7`) + display name + claim one of the 16 Midwest League teams (remaining teams are CPU-controlled). Lightweight player token in `localStorage` + optional 4-digit PIN to reclaim a team on another device.
  - **Shared Snake Draft:** Reuse the existing 8-position Snake Draft (`QB, RB, WR, OL, DL, LB, CB, S`) in live or async turn-by-turn mode (CPU auto-picks non-human teams).
  - **Weekly Matchups & Commissioner Advance:**
    - *Human vs. CPU:* Plays like Season Mode today and uploads final score + box score stats.
    - *Human vs. Human (Async H2H):* Both players play offense against the other player's drafted defense (`DL/LB/CB/S` ratings) under identical weather/field conditions; higher score wins (ties go to a 1-possession OT shootout).
    - *Advance Week:* Once all human games finish (or commissioner advances), remaining CPU games sim, standings/leaders update, and the next week unlocks.
  - **Shared League Hub:** Live Standings, Playoff Picture, League Leaders, Weekly Scoreboard, and a League Activity / Trash-Talk Feed.
- **Phased Implementation Plan:**
  1. ~~**Phase 1 — Backend Setup:**~~ *(Completed in v3.42)* Created Supabase project (`qbGame`) with `leagues`, `league_members`, and `league_games` tables, RLS policies, and `js/supabase_client.js`.
  2. ~~**Phase 2 — Online League Hub:**~~ *(Completed in v3.42)* Added **Online Shared Leagues (Beta)** inside Season Mode (`js/online_league.js`) with Create/Join by 6-char code, lobby, 16-week schedule, shared standings, and commissioner week advance.
  3. ~~**Phase 3a — Async Shared Snake Draft:**~~ *(Completed in v3.42)* 8-round turn-by-turn online snake draft with auto-CPU picks between human turns, turn-validated Supabase RPC (`submit_online_draft_pick`), live pick reveals, and power rankings.
  4. **Next Up — Same-Game Async Online Multiplayer (Standalone + League H2H):** Replace the separate-score H2H model with true same-game async multiplayer where both players play in the same game (and also available as a standalone 1v1 mode):
     - **Last-Play Visual Replay (Minimal DB Footprint):** Overwrite a single compact `last_play` JSON payload on each play (play ID, throw/run coordinates, juke/catch outcome, result) so the defending player can **watch what happened on the prior play** while keeping database storage minimal.
     - **Drive Summary Option:** Players and spectators can skip straight to a clean **drive summary** (field-position / play-by-play recap) at any time.
     - **Spectators / Watchers by Code:** Anyone with the room code can join as a **watcher** (read-only) to follow the match and watch the latest play or drive summary.
     - **Pause-Anytime Async Flow:** Players do **not** need to be online or actively ready at the same time — the game pauses cleanly in Supabase between turns/drives until the other player returns.
  5. **Phase 4 (Future) — Online Playoffs, Stat Leaders & League Chat:** 12-team online playoffs + Superb Owl, league stat leaders, and a league activity/trash-talk feed.
- **Simpler Stepping Stones (Optional):**
  - *Zero-Backend Seeded Challenge:* Deterministic daily/weekly seed so friends play the exact same plays, weather, and defenses and share a result card.
  - *Shared Leaderboard Only:* Single-table room leaderboard for 2-Min Drill / FG streaks before full 16-week season sync.

### TBD / Backlog
- **QB Scramble:** Allow the QB to tuck the ball and scramble past the LOS when receivers are covered or the pocket breaks down (distinct from RB RPO run, with slide vs. fight-for-yards fumble tradeoff).
- **Interactive 3rd-Down Defense & Turnover Moments:** Tactical play-call matchups on key CPU 3rd/4th downs (*Stack Box* / *Blitz* / *Play Deep* against formation hints) plus non-timing-bar turnover mini-moments:
  - *Spatial "Jump the Route" INT:* Read CPU receiver routes + QB eye shift and click/tap the passing lane to intercept or deflect.
  - *Blitz Lane / Shed Read:* Read the O-line slide and pick Left / Bull Rush / Right gap for a sack or strip-sack.
  - *Pursuit Angle Stop:* Click/tap ahead of a CPU ball-carrier in space to set a pursuit intercept cone (stop short of the sticks + forced-fumble chance).
- **RPO Run Alternate (Option C):** Implemented in v2.3! Keep iterating balance & feel.
- **Colorblind-Friendly Coverage Option:** Pair coverage colors with distinct geometric ring/shape indicators.
- **General UX Polish Ideas:** Controls quick-help (`?` modal), `localStorage` high scores & remembered menu settings, Pause/Resume (`P`/`Esc`) overlay, pre-snap route name labels & formation HUD tag, and keyboard/touch Pump Fake binding (`Q`/`Shift`).
- **Integrate Fading Play Lines into Difficulty:** Optionally tie `ROUTE_LINES` fade timing into higher difficulty tiers once tuned.

---

## Architecture & Pickup Notes

- **Zero-Dependency & `file://` Compatible:** Uses classic `<script>` tags with global namespaces (`window.QBConfig`, `window.QBAudio`, `window.QBEntities`, `window.QBRenderer`, `window.qbGame`) so `index.html` runs directly from disk or any static server without CORS or build steps.
- **File Map:**
  - `index.html` / `styles.css` — Minimalist `#000000` UI, top HUD (Menu, SFX, Fullscreen, Audible, Down/Distance/Spot, 2-Min Clock with pulse, Score), Main Menu (`CLASSIC / 2-MIN DRILL / PRACTICE`, 4-tier Difficulty, Weather, Play Lines, Turns / Practice Lab), and End-of-Session stats overlay.
  - `js/config.js` — All tunable constants (`FIELD`, `GAME`, `MODES`, `BALL`, `CATCH`, `SCORING`, `DEFENSE`, `DIFFICULTIES`, `WEATHER`, `ROUTE_LINES`, `DEFAULT_QB`).
  - `js/playbook.js` — 32-play `PLAYBOOK` (8 plays each for `3WR`, `3WR_1TE`, `4WR`, `2WR_2TE`) and `FORMATIONS`.
  - `js/audio.js` — Procedural Web Audio API SFX (`SoundEngine`, including `playTouchdown()`).
  - `js/entities.js` — `Quarterback`, `Receiver` (agility turn delay, press jam, waypoint `pauseTimer`, `isPointOnRemainingRoute`, deep-ball `startBallTrack` with `0.25x` vs `3.5x` turn penalties, `routeGhostDist`), `Defender` (`zone_stay`, `front`, `back`, `freezeTimer`, `startBallTrack`), and `Football` (exact 3D parabola + wind acceleration + `getPredictedLandingPoint` + replay `trail`).
  - `js/renderer.js` — High-DPI canvas renderer with two passes: **world-space** (camera zoom/pan/shake, dynamic yard numbers/End Zone/1st-down line, fading routes, 3-tier concentric catch zones, hurry-up markers) and **screen-space** (pre-snap down & distance watermark, countdown, `BLITZ!!`, hurry-up banner, wind badge, non-overlapping 6-row result banner, edge flash).
  - `js/game.js` — `PassingGame` state machine (`MENU | PRE_SNAP | PLAYING | BALL_IN_FLIGHT | TURN_RESULT | HURRY_UP | GAME_OVER`), substepped catch/defender resolution, deep-ball reactions & leverage-based separation (`_triggerBallReactions`, `_enforceDefenderSeparation`), 2-Minute Drill 4-down/TD/hurry-up engine, Practice locks, Audible, Pump Fake, and Fullscreen.
- **Coordinate System:** Horizontal `(x, y)` in yards (`x: 0..53.33`, `y: 0` = LOS, `y: 40` = top boundary, visible `y: -9..43`); vertical `z` in feet (`7 ft` release → `5 ft` target → `0 ft` ground). Canvas Y is inverted relative to world Y (`worldToCanvas`). In 2-Minute Drill, `state.yardLine` (`1..99`, smoothly scrolled during `HURRY_UP`) maps absolute field yardage into local `y = absYd - yardLine`.
- **Key Tunable Knobs (if tweaking feel next session):**
  - Hurry-up pace: `GAME.DRILL_HURRY_UP_SPEED` (`7.5`) & `GAME.DRILL_HURRY_UP_TIME_SCALE` (`2.4`) in `js/config.js`.
  - Deep-ball reactions: `BALL.REACTION_MIN_THROW_YDS` (`15`), `BALL.REACTION_TRIGGER_AIR_YDS` (`10`), `DEFENSE.BALL_TRACK_CHANCE` (`0.25`), `DEFENSE.ADJUST_OVERLAP_MOVING_SCORE` (`400`), `DEFENSE.ADJUST_OVERLAP_STOPPED_SCORE` (`475`) in `js/config.js`; `0.25x` vs `3.5x` turn penalty + braking plant in `Receiver.startBallTrack()` (`js/entities.js`).
  - Route fade timing: `GAME.ROUTE_FADE_DELAY_SEC` (`1.0`) & `GAME.ROUTE_FADE_DURATION_SEC` (`0.45`) in `js/config.js`.
- **Next-Session Hook Points:**
  - **Roguelite Drive Mode (Milestone 5):** Add `'drive'` to `MODES` in `js/config.js`, reuse the existing `yardLine` / `down` / `yardsToGo` / End Zone / red-zone route-adaptation engine in `js/game.js`, and store upgradeable player stats in a persistent roster object feeding `DEFAULT_QB` / `PLAYBOOK` receivers.
  - **Testing Note:** The built-in browser rejects `file://` URLs; serve locally with `python -m http.server 8765` when doing browser QA, or run `node --check js\*.js` for fast syntax validation.

---

## Hosting & Deployment Options

Because the game is **100% static HTML/CSS/JS** with zero build steps or backend dependencies, any static host works out of the box (for free):

1. **GitHub Pages (Easiest if using Git):**
   - Push the folder to a GitHub repo → `Settings → Pages → Deploy from branch (main / root)`.
   - Free HTTPS URL (`https://<user>.github.io/<repo>/`), automatic updates on every `git push`.
2. **Netlify (Fastest Zero-Git Option — Drag & Drop or CLI):**
   - Drag and drop the `qbGame` folder directly onto [app.netlify.com/drop](https://app.netlify.com/drop) for an instant live HTTPS URL, or connect a Git repo for continuous deploys.
   - Bonus: easy future upgrade path if we ever add serverless leaderboards/functions.
3. **Cloudflare Pages:**
   - Free unlimited bandwidth, fast global CDN, supports direct folder upload or Git integration (great if we later add a Cloudflare Worker + KV/D1 global leaderboard).
4. **Vercel:**
   - Connect a Git repo or run `npx vercel` from the folder for instant preview & production URLs.
5. **itch.io (Best for Game Discovery & Sharing):**
   - Zip the project folder (`index.html` at root) and upload as an HTML5 web game — embeds cleanly in-browser with built-in fullscreen button, comments, and game page.

### Quick Pre-Hosting Checklist
- [x] Add a minimal `<link rel="icon">` (inline SVG football icon) and `<meta name="description">` / Open Graph tags in `index.html`.
- [x] Verify relative paths (`styles.css`, `js/*.js`) work on subpath URLs like `/qbGame/` (all relative, no leading `/`).
- [x] Add `.gitignore` (ready for `git init` if using GitHub Pages / Netlify / Cloudflare Git auto-deploys).
- [x] Add keyboard (`Q`) and HUD tap (`PUMP FAKE`) Pump Fake support for mobile & trackpad players.

