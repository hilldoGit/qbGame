'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts, withSeededRandom } = require('./helpers');

describe('QBFullGame formatters, storage & CPU drive simulator', () => {
  const ctx = loadScripts(['js/config.js', 'js/fullgame.js']);
  const { FULL_GAME } = ctx.QBConfig;
  const { FullGameStorage, simulateCpuDrive, formatClock, formatSpot, formatQuarter } = ctx.QBFullGame;

  it('formats clocks, field spots, and quarters cleanly', () => {
    assert.equal(formatClock(0), '0:00');
    assert.equal(formatClock(5), '0:05');
    assert.equal(formatClock(125), '2:05');
    assert.equal(formatClock(-10), '0:00');

    assert.equal(formatSpot(25), 'OWN 25');
    assert.equal(formatSpot(50), '50');
    assert.equal(formatSpot(75), 'OPP 25');
    assert.equal(formatSpot(0), 'OWN 1');
    assert.equal(formatSpot(120), 'OPP 1');

    assert.equal(formatQuarter(1), 'Q1');
    assert.equal(formatQuarter(4), 'Q4');
    assert.equal(formatQuarter(5), 'OT');
  });

  it('saves, loads, summarizes, and clears Full Game snapshots', () => {
    FullGameStorage.clear();
    assert.equal(FullGameStorage.load(), null);

    const snap = {
      quarter: 3,
      clockSec: 185,
      playerScore: 21,
      cpuScore: 17,
      difficulty: 'medium',
    };
    assert.equal(FullGameStorage.save(snap), true);
    const loaded = FullGameStorage.load();
    assert.deepEqual(loaded, snap);

    const summary = FullGameStorage.formatSummary(loaded);
    assert.match(summary, /Q3/);
    assert.match(summary, /3:05/);
    assert.match(summary, /YOU 21/);
    assert.match(summary, /17 CPU/);
    assert.match(summary, /MEDIUM/);

    // Corrupted or wrong-schema saves should safely return null
    ctx.localStorage.setItem(
      FULL_GAME.SAVE_STORAGE_KEY,
      JSON.stringify({ schemaVersion: -1, data: snap })
    );
    assert.equal(FullGameStorage.load(), null);

    FullGameStorage.clear();
    assert.equal(FullGameStorage.load(), null);
  });

  it('simulateCpuDrive produces valid outcomes and invariants across difficulties', () => {
    const validOutcomes = new Set([
      'TOUCHDOWN',
      'FG_GOOD',
      'FG_MISS',
      'PUNT',
      'DOWNS',
      'TURNOVER',
      'SAFETY',
      'HALFTIME',
      'CLOCK_EXPIRED',
    ]);

    withSeededRandom(42, ctx.Math, () => {
      for (const difficulty of ['easy', 'medium', 'hard']) {
        for (let i = 0; i < 40; i++) {
          const res = simulateCpuDrive({
            startYardLine: 1 + ((i * 7) % 95),
            difficulty,
            quarter: (i % 4) + 1,
            clockSec: 30 + ((i * 37) % FULL_GAME.QUARTER_DURATION),
            cpuScore: (i % 3) * 7,
            playerScore: ((i + 1) % 3) * 7,
          });

          assert.ok(validOutcomes.has(res.outcome), `Unexpected outcome: ${res.outcome}`);
          assert.ok(Array.isArray(res.plays), 'plays must be an array');
          assert.ok(res.endClockSec >= 0, `Negative endClockSec: ${res.endClockSec}`);
          assert.ok(res.endQuarter >= 1, `Invalid endQuarter: ${res.endQuarter}`);
          assert.ok(
            res.playerStartYard >= 1 && res.playerStartYard <= 99,
            `Out-of-bounds playerStartYard: ${res.playerStartYard}`
          );
          assert.ok(res.summaryText.length > 0, 'summaryText should be non-empty');

          if (res.outcome === 'TOUCHDOWN') {
            assert.ok(res.pointsScored >= 6 && res.pointsScored <= 8);
            assert.equal(res.cpuStatsDelta.tds, 1);
          } else if (res.outcome === 'FG_GOOD') {
            assert.equal(res.pointsScored, 3);
            assert.equal(res.cpuStatsDelta.fgs, 1);
          } else if (res.outcome === 'SAFETY') {
            assert.equal(res.playerPointsScored, 2);
            assert.equal(res.pointsScored, 0);
          } else {
            assert.equal(res.pointsScored, 0);
          }
        }
      }
    });
  });

  it('handles end-of-half and end-of-regulation clock expiration cleanly', () => {
    withSeededRandom(12345, ctx.Math, () => {
      const halfRes = simulateCpuDrive({
        startYardLine: 25,
        difficulty: 'medium',
        quarter: 2,
        clockSec: 2,
        cpuScore: 7,
        playerScore: 7,
        cpuTimeouts: 0,
        twoMinWarningDone: true,
      });
      assert.ok(
        ['HALFTIME', 'TOUCHDOWN', 'FG_GOOD', 'FG_MISS', 'TURNOVER', 'SAFETY', 'DOWNS', 'PUNT'].includes(
          halfRes.outcome
        )
      );
      assert.ok(halfRes.endClockSec >= 0);

      const q4Res = simulateCpuDrive({
        startYardLine: 25,
        difficulty: 'medium',
        quarter: 4,
        clockSec: 1,
        cpuScore: 14,
        playerScore: 14,
        cpuTimeouts: 0,
        twoMinWarningDone: true,
      });
      assert.ok(q4Res.endClockSec >= 0);
    });
  });
});
