'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts, withSeededRandom } = require('./helpers');

describe('QBSeasonLeague & QBSeasonEngine', () => {
  const ctx = loadScripts(['js/config.js', 'js/season_league.js', 'js/season_engine.js']);
  const League = ctx.QBSeasonLeague;
  const Engine = ctx.QBSeasonEngine;

  it('league has 16 teams split across 2 conferences and 4 divisions', () => {
    assert.equal(League.CONFERENCES.length, 2);
    assert.equal(League.TEAMS.length, 16);

    for (const conf of League.CONFERENCES) {
      assert.equal(conf.divisions.length, 2);
      const confTeams = League.TEAMS.filter((t) => t.conference === conf.id);
      assert.equal(confTeams.length, 8);
      for (const div of conf.divisions) {
        const divTeams = League.TEAMS.filter((t) => t.division === div.id);
        assert.equal(divTeams.length, 4);
      }
    }
  });

  it('generateSchedule builds a balanced 16-week, 128-game season', () => {
    withSeededRandom(101, ctx.Math, () => {
      const schedule = League.generateSchedule();
      assert.equal(schedule.length, 16);

      const homeCounts = {};
      const awayCounts = {};
      for (const t of League.TEAMS) {
        homeCounts[t.id] = 0;
        awayCounts[t.id] = 0;
      }

      for (const wk of schedule) {
        assert.equal(wk.games.length, 8, `Week ${wk.week} should have 8 games`);
        const seenThisWeek = new Set();
        for (const g of wk.games) {
          assert.notEqual(g.home, g.away, 'Team cannot play itself');
          assert.ok(!seenThisWeek.has(g.home), `${g.home} scheduled twice in week ${wk.week}`);
          assert.ok(!seenThisWeek.has(g.away), `${g.away} scheduled twice in week ${wk.week}`);
          seenThisWeek.add(g.home);
          seenThisWeek.add(g.away);
          homeCounts[g.home] += 1;
          awayCounts[g.away] += 1;
        }
      }

      for (const t of League.TEAMS) {
        assert.equal(homeCounts[t.id] + awayCounts[t.id], 16, `${t.id} should play 16 games`);
        assert.equal(homeCounts[t.id], 8, `${t.id} should have 8 home games`);
        assert.equal(awayCounts[t.id], 8, `${t.id} should have 8 away games`);
      }
    });
  });

  it('snake draft assigns all 8 positions to all 16 teams with ranks 1..16', () => {
    withSeededRandom(202, ctx.Math, () => {
      const teamIds = League.TEAMS.map((t) => t.id);
      const userTeam = teamIds[0];
      const draft = Engine.createDraftState(teamIds, userTeam);
      assert.equal(draft.pickOrder.length, 128);

      Engine.autoCompleteDraft(draft);
      assert.equal(draft.completed, true);
      assert.equal(draft.history.length, 128);

      for (const pos of Engine.POSITIONS) {
        const seenRanks = new Set();
        for (const tid of teamIds) {
          const entry = draft.rosters[tid][pos.id];
          assert.ok(entry && typeof entry === 'object', `Missing roster entry for ${tid}/${pos.id}`);
          assert.ok(entry.rank >= 1 && entry.rank <= 16, `Invalid rank ${entry.rank} for ${tid}/${pos.id}`);
          if (pos.id === 'QB') {
            assert.ok(entry.archetype, `QB entry missing archetype for ${tid}`);
          }
          seenRanks.add(entry.rank);
        }
        assert.equal(seenRanks.size, 16, `Position ${pos.id} should distribute all 16 unique ranks`);
      }

      const ovr = Engine.computeTeamOverall(draft.rosters[userTeam]);
      assert.ok(ovr >= 60 && ovr <= 99, `Team overall out of expected range: ${ovr}`);
    });
  });

  it('simulates a full 16-week season and advances 12-team playoffs to a Superb Owl champion', () => {
    withSeededRandom(303, ctx.Math, () => {
      const teamIds = League.TEAMS.map((t) => t.id);
      const rosters = Engine.generateRandomizedRosters(teamIds);
      const schedule = League.generateSchedule();

      // Simulate every regular season game
      for (const wk of schedule) {
        for (const g of wk.games) {
          const res = Engine.simulateCpuGame(g.home, g.away, rosters, {
            weather: g.weather,
            isPlayoff: false,
          });
          g.played = true;
          g.homeScore = res.homeScore;
          g.awayScore = res.awayScore;
          g.ot = res.ot;
          g.boxScore = { home: res.homeBox, away: res.awayBox };
        }
      }

      const standings = Engine.computeStandings(schedule);
      for (const tid of teamIds) {
        const row = standings[tid];
        assert.equal(row.w + row.l + row.t, 16, `${tid} must have 16 played games in standings`);
      }

      const playoffs = Engine.createPlayoffs(schedule);
      assert.equal(playoffs.round, 1);
      assert.equal(playoffs.rounds[1].length, 4);

      // Play through all 4 playoff rounds (Wild Card, Divisional, Conf Champ, Superb Owl)
      const expectedCounts = { 1: 4, 2: 4, 3: 2, 4: 1 };
      for (let r = 1; r <= 4; r++) {
        assert.equal(playoffs.round, r);
        const games = playoffs.rounds[r];
        assert.equal(games.length, expectedCounts[r], `Round ${r} game count mismatch`);

        for (const g of games) {
          const res = Engine.simulateCpuGame(g.home, g.away, rosters, {
            weather: g.weather,
            isPlayoff: true,
          });
          assert.notEqual(res.homeScore, res.awayScore, 'Playoff games cannot end in a tie');
          g.played = true;
          g.homeScore = res.homeScore;
          g.awayScore = res.awayScore;
          g.ot = res.ot;
          const homeWon = res.homeScore > res.awayScore;
          g.winner = homeWon ? g.home : g.away;
          g.winnerSeed = homeWon ? g.homeSeed : g.awaySeed;
        }

        const advanced = Engine.advancePlayoffsIfRoundComplete(playoffs);
        assert.equal(advanced, true, `Round ${r} should advance`);
      }

      assert.ok(playoffs.champion && teamIds.includes(playoffs.champion), 'Champion should be crowned');
    });
  });

  it('SeasonStorage saves, loads, and deletes slots cleanly', () => {
    const slotId = Engine.SLOT_IDS[0];
    Engine.SeasonStorage.deleteSlot(slotId);
    const empty = Engine.SeasonStorage.loadAll()[slotId];
    assert.equal(empty.activeSeason, null);

    Engine.SeasonStorage.saveSlot(slotId, {
      trophyCase: [{ seasonNum: 1, teamId: League.TEAMS[0].id }],
      activeSeason: null,
      offseason: null,
    });

    const loaded = Engine.SeasonStorage.loadAll()[slotId];
    assert.equal(loaded.trophyCase.length, 1);
    assert.equal(loaded.trophyCase[0].seasonNum, 1);

    Engine.SeasonStorage.deleteSlot(slotId);
    assert.equal(Engine.SeasonStorage.loadAll()[slotId].trophyCase.length, 0);
  });
});
