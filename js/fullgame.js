(function (global) {
  'use strict';

  const { FULL_GAME } = global.QBConfig;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function formatSpot(yd) {
    const r = Math.round(clamp(yd, 1, 99));
    if (r === 50) return '50';
    return r < 50 ? `OWN ${r}` : `OPP ${100 - r}`;
  }

  function formatQuarter(q) {
    return q <= 4 ? `Q${q}` : 'OT';
  }

  function formatDownDist(down, yardsToGo, yardLine) {
    const ord = down === 1 ? '1ST' : down === 2 ? '2ND' : down === 3 ? '3RD' : '4TH';
    const isGoal = yardLine + yardsToGo >= 100;
    const dist = isGoal ? 'GOAL' : String(Math.max(1, Math.round(yardsToGo)));
    return `${ord} & ${dist}`;
  }

  // =========================================================================
  // LocalStorage Save / Resume for Full Game Mode
  // =========================================================================
  const FullGameStorage = {
    save(snapshot) {
      try {
        const payload = {
          schemaVersion: FULL_GAME.SAVE_SCHEMA_VERSION,
          savedAt: Date.now(),
          data: snapshot,
        };
        global.localStorage.setItem(FULL_GAME.SAVE_STORAGE_KEY, JSON.stringify(payload));
        return true;
      } catch (_e) {
        return false;
      }
    },

    load() {
      try {
        const raw = global.localStorage.getItem(FULL_GAME.SAVE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (
          !parsed ||
          parsed.schemaVersion !== FULL_GAME.SAVE_SCHEMA_VERSION ||
          !parsed.data
        ) {
          return null;
        }
        return parsed.data;
      } catch (_e) {
        return null;
      }
    },

    clear() {
      try {
        global.localStorage.removeItem(FULL_GAME.SAVE_STORAGE_KEY);
      } catch (_e) {
        // ignore
      }
    },

    formatSummary(snap) {
      if (!snap) return '';
      const qLabel = formatQuarter(snap.quarter || 1);
      const clk = formatClock(snap.clockSec ?? FULL_GAME.QUARTER_DURATION);
      const diff = (snap.difficulty || 'easy').toUpperCase();
      return `${qLabel} ${clk}  •  YOU ${snap.playerScore || 0} – ${snap.cpuScore || 0} CPU  •  ${diff}`;
    },
  };

  // =========================================================================
  // Situationally Smart CPU Offensive Drive Simulator
  // =========================================================================
  const DIFF_PROFILES = {
    easy: {
      runMean: 3.9,
      passCompProb: 0.62,
      passMean: 7.9,
      explosiveChance: 0.075,
      turnoverChance: 0.026,
      sackChance: 0.06,
      fgAccuracyBonus: -0.02,
    },
    medium: {
      runMean: 4.35,
      passCompProb: 0.65,
      passMean: 8.6,
      explosiveChance: 0.10,
      turnoverChance: 0.022,
      sackChance: 0.055,
      fgAccuracyBonus: 0.01,
    },
    hard: {
      runMean: 4.45,
      passCompProb: 0.655,
      passMean: 8.75,
      explosiveChance: 0.105,
      turnoverChance: 0.021,
      sackChance: 0.054,
      fgAccuracyBonus: 0.02,
    },
  };

  function simulateCpuDrive({
    startYardLine = 25,
    startDown = 1,
    startYardsToGo = null,
    difficulty = 'easy',
    quarter = 1,
    clockSec = FULL_GAME.QUARTER_DURATION,
    cpuScore = 0,
    playerScore = 0,
    cpuTimeouts = FULL_GAME.TIMEOUTS_PER_HALF,
    twoMinWarningDone = false,
    otState = null,
    wind = null,
    quarterDuration = FULL_GAME.QUARTER_DURATION,
    cpuDriveMod = null,
  }) {
    const baseProfile = DIFF_PROFILES[difficulty] || DIFF_PROFILES.easy;

    // 14-point floor boost: if CPU is still below 14 pts, dial up offensive rhythm
    let floorBoost = 0;
    if (cpuScore < 14) {
      if (quarter === 2 && cpuScore < 7) floorBoost = 0.28;
      else if (quarter === 3) floorBoost = cpuScore < 7 ? 0.55 : 0.35;
      else if (quarter === 4) floorBoost = clockSec < 480 ? 0.78 : 0.55;
    }

    const dm = cpuDriveMod || {};
    const profile = {
      runMean: clamp(baseProfile.runMean + floorBoost * 2.2 + (dm.runMeanDelta || 0), 2.1, 7.2),
      passCompProb: clamp(baseProfile.passCompProb + floorBoost * 0.14 + (dm.passCompDelta || 0), 0.42, 0.88),
      passMean: clamp(baseProfile.passMean + floorBoost * 3.0 + (dm.passMeanDelta || 0), 5.5, 14.0),
      explosiveChance: clamp(baseProfile.explosiveChance + floorBoost * 0.08 + (dm.explosiveDelta || 0), 0.03, 0.30),
      turnoverChance: clamp(baseProfile.turnoverChance * (1 - floorBoost * 0.7) + (dm.turnoverDelta || 0), 0.005, 0.075),
      sackChance: clamp(baseProfile.sackChance * (1 - floorBoost * 0.5) + (dm.sackDelta || 0), 0.015, 0.14),
      fgAccuracyBonus: baseProfile.fgAccuracyBonus + floorBoost * 0.04,
    };

    const plays = [];
    let yardLine = Math.round(clamp(startYardLine, 1, 99));
    let down = clamp(startDown || 1, 1, 4);
    let yardsToGo =
      startYardsToGo !== null && startYardsToGo !== undefined
        ? Math.max(1, Math.min(startYardsToGo, 100 - yardLine))
        : Math.min(10, 100 - yardLine);
    let q = quarter;
    let clk = clockSec;
    let timeouts = cpuTimeouts;
    let twoMinDone = Boolean(twoMinWarningDone);
    let windFlips = 0;
    let totalYards = 0;
    let driveElapsedSec = 0;
    let playCount = 0;
    let sacks = 0;
    let pointsScored = 0;
    let playerPointsScored = 0;
    let outcome = 'PUNT';
    let playerStartYard = FULL_GAME.KICKOFF_YARD_LINE;
    let halfEnded = false;
    let gameEnded = false;

    const windMph = wind && wind.mode !== 'off' ? wind.mph || 0 : 0;
    const isEndHalfQ = () => q === 2 || q === 4 || q >= 5;
    const scoreDiff = cpuScore - playerScore; // positive = CPU leading

    function burnClock(sec, clockStopsAfter = false) {
      const cappedSec = Math.min(Math.max(0, sec), FULL_GAME.PLAY_CLOCK_MAX_SEC || 40);
      const prevClk = clk;
      let nextClk = Math.max(0, clk - cappedSec);

      // Clean stop at 2:00 in Q2 and Q4
      if (
        (q === 2 || q === 4) &&
        !twoMinDone &&
        nextClk <= FULL_GAME.TWO_MIN_WARNING
      ) {
        twoMinDone = true;
        clk = prevClk > FULL_GAME.TWO_MIN_WARNING ? FULL_GAME.TWO_MIN_WARNING : prevClk;
        driveElapsedSec += Math.max(0, prevClk - clk);
        plays.push({
          text: `TWO-MINUTE WARNING (${formatQuarter(q)} ${formatClock(clk)})`,
          startYard: yardLine,
          yardLine,
          down,
          yardsToGo,
          clockAfter: clk,
          quarterAfter: q,
          isWarning: true,
          tone: 'info',
        });
        return true;
      }

      // Situational CPU offensive timeout: end of Q2 trying to score, or late Q4/OT when losing
      if (
        !clockStopsAfter &&
        isEndHalfQ() &&
        clk <= (q === 4 ? 120 : 95) &&
        nextClk > 0 &&
        timeouts > 0 &&
        (q === 2 || scoreDiff < 0)
      ) {
        timeouts -= 1;
        clk = Math.max(0, prevClk - Math.min(7, sec));
        driveElapsedSec += Math.max(0, prevClk - clk);
        plays.push({
          text: `CPU CALLS TIMEOUT (${timeouts} LEFT)`,
          startYard: yardLine,
          yardLine,
          down,
          yardsToGo,
          clockAfter: clk,
          quarterAfter: q,
          tone: 'info',
        });
        return true;
      }

      clk = nextClk;
      driveElapsedSec += Math.max(0, prevClk - clk);
      return false;
    }

    function checkQuarterExpired() {
      if (clk > 0) return false;
      if (q === 1 || q === 3) {
        const prevQ = q;
        q += 1;
        clk = quarterDuration;
        twoMinDone = false;
        windFlips += 1;
        plays.push({
          text: `END OF Q${prevQ} — SIDES & WIND FLIP`,
          yardLine,
          down,
          yardsToGo,
          clockAfter: clk,
          quarterAfter: q,
          isWarning: true,
          tone: 'info',
        });
        return false; // Drive continues into next quarter!
      }
      if (q === 2) {
        outcome = 'HALFTIME';
        halfEnded = true;
        plays.push({
          text: 'HALFTIME — CLOCK EXPIRES',
          yardLine,
          down,
          yardsToGo,
          clockAfter: 0,
          quarterAfter: q,
          isWarning: true,
          tone: 'info',
        });
        return true;
      }
      // Q4 or OT clock expired
      outcome = 'CLOCK_EXPIRED';
      gameEnded = true;
      plays.push({
        text: q === 4 ? 'END OF REGULATION!' : 'END OF OVERTIME!',
        yardLine,
        down,
        yardsToGo,
        clockAfter: 0,
        quarterAfter: q,
        isWarning: true,
        tone: 'info',
      });
      return true;
    }

    // Main drive simulation loop (cap at 22 plays for safety)
    for (let step = 0; step < 22; step++) {
      if (checkQuarterExpired()) break;

      const playDownDist = formatDownDist(down, yardsToGo, yardLine);

      const hurryUp =
        isEndHalfQ() &&
        clk <= 150 &&
        (q === 2 || scoreDiff <= 0 || (otState && otState.active));
      const chewClock = q === 4 && scoreDiff > 0 && clk <= 260;

      // Kneel out the game if CPU leads late in Q4
      if (q === 4 && scoreDiff > 0 && clk <= 120 && down <= 3) {
        const clkBefore = clk;
        const startYd = yardLine;
        playCount += 1;
        yardLine = Math.max(1, yardLine - 1);
        down += 1;
        yardsToGo += 1;
        const stoppedByEvent = burnClock(Math.min(clk, 38), false);
        plays.push({
          text: `${playDownDist} • CPU QB kneels (-1 yd) — running clock`,
          startYard: startYd,
          yardLine,
          down,
          yardsToGo,
          isKneel: true,
          clockBefore: clkBefore,
          clockAfter: clk,
          quarterAfter: q,
          clockRunningAfter: !stoppedByEvent && clkBefore > 3,
          tone: 'neutral',
        });
        if (checkQuarterExpired()) break;
        if (down <= 4) continue;
      }

      // End-of-half / end-of-game buzzer-beater FG check on any down
      const fgDist = 100 - yardLine + FULL_GAME.FG_SNAP_HOLD_YDS;
      const mustScoreTd =
        (q === 4 && clk <= 180 && scoreDiff < -3 && scoreDiff >= -8) ||
        (otState && otState.playerScoredTd && !otState.cpuPossessed);

      if (
        isEndHalfQ() &&
        clk <= 18 &&
        fgDist <= 56 &&
        !mustScoreTd &&
        (q === 2 || scoreDiff <= 0)
      ) {
        const makeProb = clamp(
          0.97 - Math.max(0, fgDist - 32) * 0.013 + profile.fgAccuracyBonus - windMph * 0.005,
          0.35,
          0.98
        );
        const good = Math.random() < makeProb;
        burnClock(Math.min(clk, 5), true);
        if (good) {
          pointsScored = 3;
          outcome = 'FG_GOOD';
          playerStartYard = FULL_GAME.KICKOFF_YARD_LINE;
          plays.push({
            text: `${playDownDist} • CPU ${fgDist}-YD FIELD GOAL IS GOOD! (+3)`,
            yardLine: 100,
            down,
            yardsToGo,
            clockAfter: clk,
            quarterAfter: q,
            isScoring: true,
            tone: 'danger',
          });
        } else {
          outcome = 'FG_MISS';
          playerStartYard = Math.max(20, 100 - Math.max(7, yardLine - 7));
          plays.push({
            text: `${playDownDist} • CPU ${fgDist}-YD FIELD GOAL IS NO GOOD!`,
            yardLine,
            down,
            yardsToGo,
            clockAfter: clk,
            quarterAfter: q,
            tone: 'good',
          });
        }
        break;
      }

      // 4th down decision
      if (down === 4) {
        const goForIt =
          (q === 4 && scoreDiff < 0 && clk <= 220) ||
          (otState && otState.active && otState.mustScore) ||
          (yardLine >= 55 && yardsToGo <= 2 && Math.random() < 0.35);

        if (!goForIt && fgDist <= 55 && !mustScoreTd) {
          const makeProb = clamp(
            0.97 - Math.max(0, fgDist - 32) * 0.013 + profile.fgAccuracyBonus - windMph * 0.005,
            0.35,
            0.98
          );
          const good = Math.random() < makeProb;
          burnClock(Math.min(clk, 6), true);
          if (good) {
            pointsScored = 3;
            outcome = 'FG_GOOD';
            playerStartYard = FULL_GAME.KICKOFF_YARD_LINE;
            plays.push({
              text: `${playDownDist} • CPU ${fgDist}-YD FIELD GOAL IS GOOD! (+3)`,
              yardLine: 100,
              down: 4,
              yardsToGo,
              clockAfter: clk,
              quarterAfter: q,
              isScoring: true,
              tone: 'danger',
            });
          } else {
            outcome = 'FG_MISS';
            playerStartYard = Math.max(20, 100 - Math.max(7, yardLine - 7));
            plays.push({
              text: `${playDownDist} • CPU ${fgDist}-YD FG MISSES WIDE!`,
              yardLine,
              down: 4,
              yardsToGo,
              clockAfter: clk,
              quarterAfter: q,
              tone: 'good',
            });
          }
          break;
        }

        if (!goForIt) {
          const puntYds = Math.round(clamp(randRange(38, 52) - windMph * 0.15, 30, 58));
          const land = yardLine + puntYds;
          const tb = land >= 100;
          playerStartYard = tb ? FULL_GAME.TOUCHBACK_YARD_LINE : Math.max(2, 100 - land);
          burnClock(Math.min(clk, 7), true);
          outcome = 'PUNT';
          plays.push({
            text: tb
              ? `${playDownDist} • CPU punts ${puntYds} yds (TOUCHBACK → OWN 20)`
              : `${playDownDist} • CPU punts ${puntYds} yds (${formatSpot(playerStartYard)})`,
            yardLine: tb ? 80 : land,
            down: 4,
            yardsToGo,
            clockAfter: clk,
            quarterAfter: q,
            isPunt: true,
            tone: 'good',
          });
          break;
        }
      }

      // Run a normal offensive play
      playCount += 1;
      const preferPass =
        hurryUp ||
        (down >= 3 && yardsToGo >= 4) ||
        (!chewClock && Math.random() < 0.56);

      const roll = Math.random();
      let gained = 0;
      let desc = '';
      let clockStops = false;
      let tone = 'neutral';

      if (roll < profile.turnoverChance) {
        // Interception or fumble!
        const isInt = preferPass || Math.random() < 0.65;
        const rawSpot = yardLine + (isInt ? Math.round(randRange(6, 18)) : 0);
        const isEzInt = isInt && rawSpot >= 100;
        const spot = isEzInt ? 100 : clamp(rawSpot, 5, 99);
        playerStartYard = isEzInt
          ? FULL_GAME.TOUCHBACK_YARD_LINE
          : Math.max(1, 100 - spot);
        burnClock(Math.min(clk, 7), true);
        outcome = 'TURNOVER';
        plays.push({
          text: isEzInt
            ? `${playDownDist} • INTERCEPTED IN THE END ZONE! Touchback — your ball at OWN 20!`
            : isInt
            ? `${playDownDist} • INTERCEPTED! Your defense picks it off at ${formatSpot(spot)}!`
            : `${playDownDist} • FUMBLE RECOVERED! Your defense forces a turnover at ${formatSpot(spot)}!`,
          yardLine: spot,
          down,
          yardsToGo,
          clockAfter: clk,
          quarterAfter: q,
          isTurnover: true,
          tone: 'good',
        });
        break;
      } else if (preferPass) {
        const passRoll = Math.random();
        if (passRoll < profile.sackChance) {
          sacks += 1;
          gained = -Math.round(randRange(4, 8));
          desc = `SACKED for ${gained} yds!`;
          tone = 'good';
        } else if (passRoll < profile.sackChance + profile.passCompProb) {
          const isExplosive = Math.random() < profile.explosiveChance;
          const rawGained = isExplosive
            ? Math.round(randRange(18, 36))
            : Math.round(clamp(randRange(2, profile.passMean * 1.7), 1, 24));
          // Cap credited yards at the goal line (yards deep in end zone don't count)
          gained = Math.min(rawGained, 100 - yardLine);
          clockStops = hurryUp && Math.random() < 0.45 && yardLine + gained < 100;
          desc = isExplosive && gained >= 15
            ? `Big pass completion for +${gained} yds!`
            : `Pass complete for +${gained} yds${clockStops ? ' (OB)' : ''}`;
          tone = isExplosive ? 'warn' : 'neutral';
        } else {
          gained = 0;
          clockStops = true;
          desc = 'Pass incomplete';
          tone = 'good';
        }
      } else {
        const isExplosive = Math.random() < profile.explosiveChance * 0.7;
        const rawGained = isExplosive
          ? Math.round(randRange(12, 26))
          : Math.round(clamp(randRange(-1, profile.runMean * 2.1), -2, 14));
        // Cap credited yards at the goal line (yards deep in end zone don't count)
        gained = Math.min(rawGained, 100 - yardLine);
        desc =
          gained <= 0
            ? `Run stuffed for ${gained} yds`
            : isExplosive && gained >= 12
            ? `Breakaway run for +${gained} yds!`
            : `Run up the middle for +${gained} yds`;
        tone = gained <= 0 ? 'good' : isExplosive ? 'warn' : 'neutral';
      }

      const newYardLine = yardLine + gained;
      const playStartYard = yardLine;
      totalYards += newYardLine <= 0 ? -yardLine : gained;

      // CPU Safety! Sacked or tackled in own end zone -> Player +2 pts & free-kick punt from CPU 20
      if (newYardLine <= 0) {
        burnClock(Math.min(clk, 6), true);
        playerPointsScored = 2;
        outcome = 'SAFETY';
        const fkPunt = Math.round(clamp(randRange(38, 52) - windMph * 0.15, 30, 58));
        const fkLand = 20 + fkPunt;
        const fkTb = fkLand >= 100;
        playerStartYard = fkTb ? FULL_GAME.TOUCHBACK_YARD_LINE : Math.max(2, 100 - fkLand);
        plays.push({
          text: `${playDownDist} • SAFETY!! ${desc} in own end zone (+2 YOU) • Free kick from CPU 20 → ${formatSpot(playerStartYard)}`,
          startYard: playStartYard,
          yardLine: 0,
          down,
          yardsToGo,
          clockAfter: clk,
          quarterAfter: q,
          isTurnover: true,
          tone: 'good',
        });
        break;
      }

      // Play time + runoff
      const playSec = clockStops
        ? Math.round(randRange(5, 8))
        : hurryUp
        ? Math.round(randRange(9, 15))
        : chewClock
        ? Math.round(randRange(36, 42))
        : Math.round(randRange(32, 39));

      if (newYardLine >= 100) {
        // CPU TOUCHDOWN!
        burnClock(Math.min(clk, 7), true);
        const postTdDiff = cpuScore + 6 - playerScore;
        const goForTwo =
          (q === 4 && (postTdDiff === -2 || postTdDiff === -1 || postTdDiff === 1 || postTdDiff === -5)) ||
          (q === 3 && postTdDiff === -2);
        let convPts = 0;
        let convText = '';
        if (goForTwo) {
          const made2 = Math.random() < (difficulty === 'hard' ? 0.56 : difficulty === 'medium' ? 0.48 : 0.40);
          convPts = made2 ? 2 : 0;
          convText = made2 ? '2-PT GOOD (+8)' : '2-PT FAILED (+6)';
        } else {
          const madePat = Math.random() < clamp(0.95 - windMph * 0.003, 0.82, 0.97);
          convPts = madePat ? 1 : 0;
          convText = madePat ? 'PAT GOOD (+7)' : 'PAT MISSED (+6)';
        }
        pointsScored = 6 + convPts;
        outcome = 'TOUCHDOWN';
        playerStartYard = FULL_GAME.KICKOFF_YARD_LINE;
        plays.push({
          text: `${playDownDist} • TOUCHDOWN CPU! ${desc} • ${convText}`,
          startYard: playStartYard,
          yardLine: 100,
          down,
          yardsToGo,
          clockAfter: clk,
          quarterAfter: q,
          isScoring: true,
          tone: 'danger',
        });
        break;
      }

      yardLine = clamp(newYardLine, 1, 99);
      const gotFirst = gained >= yardsToGo;
      if (gotFirst) {
        down = 1;
        yardsToGo = Math.min(10, 100 - yardLine);
      } else {
        down += 1;
        yardsToGo = Math.max(1, yardsToGo - gained);
      }

      const clkBeforePlay = clk;
      const isTurnoverOnDowns = down > 4;
      const effectivePlaySec = isTurnoverOnDowns ? Math.round(randRange(5, 8)) : playSec;
      const stoppedByEvent = burnClock(
        Math.min(clk, effectivePlaySec),
        clockStops || isTurnoverOnDowns
      );

      if (isTurnoverOnDowns) {
        // Turnover on downs!
        outcome = 'DOWNS';
        playerStartYard = Math.max(1, 100 - yardLine);
        plays.push({
          text: `${playDownDist} • 4TH DOWN STOP! ${desc} — YOUR BALL AT ${formatSpot(playerStartYard)}!`,
          yardLine,
          down: 4,
          yardsToGo,
          clockBefore: clkBeforePlay,
          clockAfter: clk,
          quarterAfter: q,
          clockRunningAfter: false,
          isTurnover: true,
          tone: 'good',
        });
        break;
      }

      plays.push({
        text: `${playDownDist} • ${desc}${gotFirst ? ' (1ST DOWN)' : ''} • ${formatSpot(yardLine)}`,
        startYard: playStartYard,
        yardLine,
        down,
        yardsToGo,
        clockBefore: clkBeforePlay,
        clockAfter: clk,
        quarterAfter: q,
        clockRunningAfter: !clockStops && !stoppedByEvent && clk > 0,
        tone,
      });

      if (checkQuarterExpired()) break;
    }

    const topText = `TIME ${formatClock(driveElapsedSec)}`;
    const summaryText =
      outcome === 'TOUCHDOWN'
        ? `CPU TOUCHDOWN (+${pointsScored} PTS) • ${playCount} PLAYS, ${totalYards} YDS • ${topText}`
        : outcome === 'FG_GOOD'
        ? `CPU FIELD GOAL (+3 PTS) • ${playCount} PLAYS, ${totalYards} YDS • ${topText}`
        : outcome === 'SAFETY'
        ? `SAFETY! (+2 YOU) • ${topText} • FREE KICK TO ${formatSpot(playerStartYard)}`
        : outcome === 'TURNOVER'
        ? `DEFENSIVE TAKEAWAY! • ${topText} • YOUR BALL AT ${formatSpot(playerStartYard)}`
        : outcome === 'DOWNS'
        ? `4TH DOWN STOP! • ${topText} • YOUR BALL AT ${formatSpot(playerStartYard)}`
        : outcome === 'FG_MISS'
        ? `CPU MISSED FG! • ${topText} • YOUR BALL AT ${formatSpot(playerStartYard)}`
        : outcome === 'HALFTIME'
        ? `HALFTIME! (${topText})`
        : outcome === 'CLOCK_EXPIRED'
        ? q === 4
          ? `END OF REGULATION! (${topText})`
          : `END OF OVERTIME! (${topText})`
        : `CPU PUNT • ${playCount} PLAYS, ${totalYards} YDS • ${topText} • YOUR BALL AT ${formatSpot(playerStartYard)}`;

    return {
      plays,
      outcome,
      pointsScored,
      playerPointsScored,
      endQuarter: q,
      endClockSec: clk,
      endCpuTimeouts: timeouts,
      endTwoMinWarningDone: twoMinDone,
      playerStartYard,
      windFlips,
      halfEnded,
      gameEnded,
      driveTimeSec: Math.round(driveElapsedSec),
      driveTimeText: formatClock(driveElapsedSec),
      summaryText,
      cpuStatsDelta: {
        plays: playCount,
        yards: totalYards,
        tds: outcome === 'TOUCHDOWN' ? 1 : 0,
        fgs: outcome === 'FG_GOOD' ? 1 : 0,
        turnovers: outcome === 'TURNOVER' ? 1 : 0,
        sacks,
      },
    };
  }

  global.QBFullGame = {
    FullGameStorage,
    simulateCpuDrive,
    formatClock,
    formatSpot,
    formatQuarter,
  };
})(window);
