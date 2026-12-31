# QB Passing Game

A minimalist, top-down HTML5 `<canvas>` quarterback passing game featuring 3D parabolic ball physics, 48 plays across 4 formations, dynamic coverage reads, weather/wind drift, and multiple game modes.

**Play Live:** https://hilldogit.github.io/qbGame/

## Game Modes

- **Classic:** Turn-based passing session with configurable turn count and end-of-session QB Grade.
- **2-Minute Drill:** Arcade drive mode with a live `2:00` clock, 4 downs / 10 yards, moving line of scrimmage from `OWN 20`, same-personnel hurry-up hustle, touchdowns (`+2,500` bonus), sack penalties, and sudden-death turnovers.
- **Practice Lab:** Unlimited reps with a formation-grouped play selector and coverage lock (`AUTO`, `ALL GREEN`, `ALL YELLOW`, `ALL RED`, `PRESS`).

## Features

- **48-Play Playbook:** 12 plays each across 4 formations (`3 WR`, `3 WR • 1 TE`, `4 WR`, `2 WR • 2 TE`) with double moves, wheels, boots, and red-zone route adaptation.
- **3D Ball Physics & Throw Control:** Parabolic arc with elevation scaling, ground shadow, throw velocity/loft control, and live aiming yardage preview.
- **Dynamic Defense & Deep-Ball Reactions:** 4 difficulty tiers (`No Defense`, `Easy`, `Medium`, `Hard`), Press / Bump-and-Run coverage, blitzes, and receiver/defender ball-tracking adjustments on throws `≥ 15 yds`.
- **Weather Modifier:** `OFF`, `WIND`, and `TORRENTIAL` modes with curved wind drift physics and bonus points per mph.
- **Broadcast Camera & Procedural Audio:** Dynamic throw-tracking zoom, 3-tier catch-zone rings, throw arc replay ghost, and Web Audio API SFX.

## Controls

| Action | Control |
| --- | --- |
| **Bullet Pass** | Quick left-click / tap |
| **Touch / Lob Pass** | Hold & release left-click / tap |
| **Pump Fake** *(post-snap)* | Right-click, `Q`, or `PUMP FAKE` button |
| **Audible** *(pre-snap)* | `A` or `AUDIBLE` button |
| **Fullscreen** | `F` or `FULLSCREEN` button |
| **Snap / Advance** | `Space` or `Enter` |
| **Restart** | `R` |
| **Main Menu** | `Esc` |

## Running Locally

Zero dependencies and no build step required:

- Open `index.html` directly in a browser, **or**
- Serve the directory with any static file server (e.g., `python -m http.server 8000`).

## Automated Tests (Pre-Push Checklist)

Before committing or pushing changes, run the zero-dependency test suite locally:

```bash
node tests/run.js
```

Use `node tests/run.js --verbose` for detailed per-test output. The suite syntax-checks all JS files, verifies `config.js` / `index.html` / `sw.js` version & precache sync, and runs unit tests for the playbook, full-game rules, season engine, and core entities.

See [ROADMAP.md](ROADMAP.md) for completed milestones, architecture notes, and upcoming plans.
