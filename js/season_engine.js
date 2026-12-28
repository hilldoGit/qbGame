(function (global) {
  'use strict';

  const POSITIONS = [
    { id: 'QB', label: 'Quarterback', short: 'QB', side: 'OFF' },
    { id: 'RB', label: 'Running Back', short: 'RB', side: 'OFF' },
    { id: 'WR', label: 'Receivers (WR/TE)', short: 'WR', side: 'OFF' },
    { id: 'OL', label: 'Offensive Line', short: 'OL', side: 'OFF' },
    { id: 'DL', label: 'Defensive Line', short: 'DL', side: 'DEF' },
    { id: 'LB', label: 'Linebackers', short: 'LB', side: 'DEF' },
    { id: 'CB', label: 'Cornerbacks', short: 'CB', side: 'DEF' },
    { id: 'S', label: 'Safeties', short: 'S', side: 'DEF' },
  ];

  const QB_ARCHETYPES = {
    GUNSLINGER: { id: 'GUNSLINGER', label: 'Gunslinger', arm: 0.07, acc: -0.02, scr: -0.08 },
    FIELD_GENERAL: { id: 'FIELD_GENERAL', label: 'Field General', arm: 0.01, acc: 0.07, scr: -0.07 },
    SCRAMBLER: { id: 'SCRAMBLER', label: 'Scrambler', arm: -0.05, acc: -0.03, scr: 0.14 },
    BALANCED: { id: 'BALANCED', label: 'Balanced', arm: 0.0, acc: 0.0, scr: 0.0 },
    UNICORN: { id: 'UNICORN', label: 'Unicorn', arm: 0.07, acc: 0.06, scr: 0.12 },
  };

  const STORAGE_KEY = 'qbGame.seasonSlots.v1';
  const SLOT_IDS = ['slot_1', 'slot_2', 'slot_3'];

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function rankToScore(rank) {
    // rank 1 -> +1.0, rank 8.5 -> 0.0, rank 16 -> -1.0
    return (8.5 - clamp(rank || 8.5, 1, 16)) / 7.5;
  }

  function rankToGrade(rank) {
    if (rank <= 2) return 'S';
    if (rank <= 5) return 'A';
    if (rank <= 9) return 'B';
    if (rank <= 13) return 'C';
    return 'D';
  }

  function avgRankToDraftGrade(avgRank) {
    if (avgRank <= 4.5) return 'S';
    if (avgRank <= 6.0) return 'A+';
    if (avgRank <= 7.2) return 'A';
    if (avgRank <= 8.2) return 'B+';
    if (avgRank <= 9.2) return 'B';
    if (avgRank <= 10.5) return 'C+';
    if (avgRank <= 11.8) return 'C';
    return 'D';
  }

  function applyTeamHandicap(roster, handicap = 0) {
    if (!roster || typeof roster !== 'object') return roster;
    const hcp = Math.max(-5, Math.min(5, Math.round(Number(handicap) || 0)));
    if (hcp === 0) return roster;
    const out = {};
    for (const p of POSITIONS) {
      const entry = roster[p.id];
      if (!entry) continue;
      const baseRank = Number(entry.rank) || 8.5;
      const adjRank = clamp(Math.round(baseRank - hcp), 1, 16);
      out[p.id] = {
        ...entry,
        rank: adjRank,
        grade: rankToGrade(adjRank),
      };
    }
    return out;
  }

  function applyLeagueHandicaps(rosters, handicaps = {}) {
    if (!rosters || typeof rosters !== 'object') return {};
    const hMap = handicaps && typeof handicaps === 'object' ? handicaps : {};
    const out = {};
    for (const teamId of Object.keys(rosters)) {
      out[teamId] = applyTeamHandicap(rosters[teamId], hMap[teamId] || 0);
    }
    return out;
  }

  function computeTeamOverall(roster) {
    if (!roster) return 75;
    let sum = 0;
    for (const p of POSITIONS) {
      sum += roster[p.id] ? roster[p.id].rank : 8.5;
    }
    const avg = sum / POSITIONS.length;
    // Map avg rank 1..16 -> OVR 99..62
    return Math.round(clamp(99 - ((avg - 1) / 15) * 37, 60, 99));
  }

  function computeSideOverall(roster, side) {
    const list = POSITIONS.filter((p) => p.side === side);
    let sum = 0;
    for (const p of list) {
      sum += roster && roster[p.id] ? roster[p.id].rank : 8.5;
    }
    const avg = sum / list.length;
    return Math.round(clamp(99 - ((avg - 1) / 15) * 37, 60, 99));
  }

  function rollQbArchetype(rank) {
    // True elite dual-threat unicorn is rare even at top ranks
    if (rank <= 3 && Math.random() < 0.12) return 'UNICORN';
    const r = Math.random();
    if (r < 0.28) return 'GUNSLINGER';
    if (r < 0.56) return 'FIELD_GENERAL';
    if (r < 0.80) return 'SCRAMBLER';
    return 'BALANCED';
  }

  // =========================================================================
  // Weighted Geometric Snake Draft Engine
  // =========================================================================
  function drawFromRemainingPool(pool) {
    // Geometric falloff: 50% idx 0, 25% idx 1, 12.5% idx 2, ... + tiny big-bust tail
    if (pool.length <= 1) {
      return pool.splice(0, 1)[0];
    }
    // 3% big bust chance if >= 6 ranks remain
    if (pool.length >= 6 && Math.random() < 0.03) {
      const bustIdx = Math.max(
        Math.floor(pool.length * 0.65),
        Math.floor(Math.random() * pool.length)
      );
      return pool.splice(Math.min(bustIdx, pool.length - 1), 1)[0];
    }

    let idx = 0;
    while (idx < pool.length - 1 && Math.random() >= 0.5) {
      idx += 1;
    }
    return pool.splice(idx, 1)[0];
  }

  function createDraftState(teamIds, userTeamId) {
    // Shuffle draft order of the 16 teams
    const order = teamIds.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    // Build 128-pick snake order (8 rounds × 16 teams)
    const pickOrder = [];
    for (let round = 1; round <= 8; round++) {
      const roundTeams = round % 2 === 1 ? order : order.slice().reverse();
      for (let i = 0; i < roundTeams.length; i++) {
        pickOrder.push({
          overall: pickOrder.length + 1,
          round,
          pickInRound: i + 1,
          teamId: roundTeams[i],
        });
      }
    }

    const pools = {};
    const posDraftedCount = {};
    for (const p of POSITIONS) {
      pools[p.id] = Array.from({ length: 16 }, (_, i) => i + 1);
      posDraftedCount[p.id] = 0;
    }

    const rosters = {};
    for (const id of teamIds) rosters[id] = {};

    return {
      order,
      userTeamId,
      pickOrder,
      currentPickIdx: 0,
      pools,
      posDraftedCount,
      rosters,
      history: [],
      completed: false,
    };
  }

  function getAllowedPositionsForPick(draft, teamId) {
    const roster = draft.rosters[teamId] || {};
    const gaps = POSITIONS.filter((p) => !roster[p.id]);
    if (!draft.isOffseason) {
      return gaps;
    }
    const slot = draft.pickOrder[draft.currentPickIdx];
    const totalRounds = draft.totalRounds || 4;
    const roundsLeft = slot ? totalRounds - slot.round + 1 : 1;
    // Forced to fill vacant positions if gaps >= remaining rounds
    if (gaps.length >= roundsLeft) {
      return gaps;
    }
    return POSITIONS.slice();
  }

  function makeDraftPick(draft, posId) {
    if (draft.completed || draft.currentPickIdx >= draft.pickOrder.length) return null;
    const slot = draft.pickOrder[draft.currentPickIdx];
    const roster = draft.rosters[slot.teamId];
    const allowed = getAllowedPositionsForPick(draft, slot.teamId);
    if (!allowed.some((p) => p.id === posId)) return null;

    const pool = draft.pools[posId];
    if (!pool || pool.length === 0) return null;

    draft.posDraftedCount[posId] += 1;
    const posPickNum = draft.posDraftedCount[posId];
    const bestAvailable = pool[0];
    const drawnRank = drawFromRemainingPool(pool);

    let tag = '';
    if (drawnRank === 1 && posPickNum >= 3) tag = 'MEGA STEAL!';
    else if (drawnRank === 1) tag = 'ELITE #1';
    else if (drawnRank <= bestAvailable && drawnRank <= 2) tag = 'STAR PICK!';
    else if (!draft.isOffseason && drawnRank <= posPickNum - 3) tag = 'STEAL!';
    else if (drawnRank >= bestAvailable + 5) tag = 'BUST!';

    const entry = {
      rank: drawnRank,
      grade: rankToGrade(drawnRank),
      draftedOverall: slot.overall,
      draftedRound: slot.round,
      posPickNum,
      tag,
    };
    if (posId === 'QB') {
      entry.archetype = rollQbArchetype(drawnRank);
    }

    let outcome = 'filled_gap';
    let prevRank = null;
    let prevGrade = null;

    if (draft.isOffseason && roster[posId]) {
      const prev = roster[posId];
      prevRank = prev.rank;
      prevGrade = prev.grade;
      if (drawnRank < prev.rank) {
        entry.offseasonStatus = 'upgraded';
        entry.replacedRank = prev.rank;
        roster[posId] = entry;
        outcome = 'upgraded';
      } else {
        // Worse or equal rookie -> keep existing incumbent!
        outcome = 'kept_incumbent';
      }
    } else {
      if (draft.isOffseason) entry.offseasonStatus = 'filled_gap';
      roster[posId] = entry;
      outcome = 'filled_gap';
    }

    const record = {
      overall: slot.overall,
      round: slot.round,
      pickInRound: slot.pickInRound,
      teamId: slot.teamId,
      posId,
      rank: drawnRank,
      grade: entry.grade,
      archetype: entry.archetype || null,
      tag,
      outcome,
      prevRank,
      prevGrade,
    };
    draft.history.push(record);
    draft.currentPickIdx += 1;
    if (draft.currentPickIdx >= draft.pickOrder.length) {
      draft.completed = true;
    }
    return record;
  }

  function pickCpuPosition(draft, teamId) {
    const roster = draft.rosters[teamId];
    const allowed = getAllowedPositionsForPick(draft, teamId);
    if (allowed.length === 0) return null;

    // Slight positional priority + value weighting so CPU drafts realistically
    const weights = allowed.map((p) => {
      const pool = draft.pools[p.id];
      const bestLeft = pool && pool.length > 0 ? pool[0] : 16;
      const basePref =
        p.id === 'QB'
          ? 2.2
          : p.id === 'WR' || p.id === 'DL' || p.id === 'CB'
          ? 1.35
          : p.id === 'OL' || p.id === 'RB'
          ? 1.15
          : 1.0;
      const scarcity = (17 - bestLeft) / 16;
      let mult = 1.0;
      if (draft.isOffseason) {
        if (!roster[p.id]) {
          mult = 3.2; // Strongly prioritize vacant gaps
        } else {
          // Only strongly consider upgrading if incumbent is noticeably worse than best available
          const gain = roster[p.id].rank - bestLeft;
          mult = gain >= 5 ? 1.45 : gain >= 2 ? 0.65 : 0.15;
        }
      }
      return basePref * mult * (0.55 + scarcity * 1.1) * randRange(0.75, 1.3);
    });

    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < allowed.length; i++) {
      r -= weights[i];
      if (r <= 0) return allowed[i].id;
    }
    return allowed[allowed.length - 1].id;
  }

  // =========================================================================
  // Offseason Dynasty Engine: Retirements + 4-Round Reverse-Standings Draft
  // =========================================================================
  function computeOffseasonDraftOrder(schedule, playoffs) {
    const League = global.QBSeasonLeague;
    const rows = computeStandings(schedule);
    // Worst record first (reverse of compareStandingsRows)
    const sorted = League.TEAMS.map((t) => rows[t.id]).sort((a, b) =>
      compareStandingsRows(b, a)
    );
    let order = sorted.map((r) => r.teamId);

    // Place Superb Owl Runner-Up at #15 and Superb Owl Champion at #16
    if (playoffs && playoffs.champion) {
      const owlGame = playoffs.rounds && playoffs.rounds[4] && playoffs.rounds[4][0];
      const champId = playoffs.champion;
      const runnerId = owlGame
        ? owlGame.home === champId
          ? owlGame.away
          : owlGame.home
        : null;
      order = order.filter((id) => id !== champId && id !== runnerId);
      if (runnerId) order.push(runnerId);
      order.push(champId);
    }
    return order;
  }

  function rollOffseasonRetirements(rosters) {
    const newRosters = {};
    const retired = {};
    const leagueNeedCounts = {};
    for (const p of POSITIONS) leagueNeedCounts[p.id] = 0;

    for (const teamId of Object.keys(rosters)) {
      const copy = {};
      for (const p of POSITIONS) {
        if (rosters[teamId][p.id]) {
          copy[p.id] = { ...rosters[teamId][p.id] };
          delete copy[p.id].offseasonStatus;
          delete copy[p.id].replacedRank;
        }
      }
      // Pick 2 distinct random position groups to retire
      const posIds = POSITIONS.map((p) => p.id);
      for (let i = posIds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [posIds[i], posIds[j]] = [posIds[j], posIds[i]];
      }
      const retiringTwo = posIds.slice(0, 2);
      retired[teamId] = retiringTwo.map((pid) => ({
        posId: pid,
        prev: copy[pid] ? { ...copy[pid] } : null,
      }));
      for (const pid of retiringTwo) {
        copy[pid] = null;
        leagueNeedCounts[pid] += 1;
      }
      newRosters[teamId] = copy;
    }

    return { rosters: newRosters, retired, leagueNeedCounts };
  }

  function createOffseasonDraftState(rostersAfterRetirements, draftOrder, userTeamId) {
    const totalRounds = 4;
    // Reverse standings, NO snake (same order all 4 rounds = 64 picks)
    const pickOrder = [];
    for (let round = 1; round <= totalRounds; round++) {
      for (let i = 0; i < draftOrder.length; i++) {
        pickOrder.push({
          overall: pickOrder.length + 1,
          round,
          pickInRound: i + 1,
          teamId: draftOrder[i],
        });
      }
    }

    // Limited-star draft pool: <= 6 S-tier prospects across ALL 8 positions combined,
    // with tapering A / B / C / D depth so every draft class has unique strengths!
    const pools = {};
    const posDraftedCount = {};
    for (const p of POSITIONS) {
      pools[p.id] = [];
      posDraftedCount[p.id] = 0;
    }

    // 1. S-tier (ranks 1-2): 4 to 6 total (never more than 6!), max 1 per position
    const numStars = 4 + Math.floor(Math.random() * 3); // 4, 5, or 6
    const posOrder = POSITIONS.map((p) => p.id);
    for (let i = posOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [posOrder[i], posOrder[j]] = [posOrder[j], posOrder[i]];
    }
    for (let i = 0; i < numStars; i++) {
      const pid = posOrder[i];
      pools[pid].push(Math.random() < 0.45 ? 1 : 2);
    }

    // 2. A-tier (ranks 3-5): 1 to 2 per position (slightly fewer where an S already exists)
    for (const p of POSITIONS) {
      const hasS = pools[p.id].length > 0;
      const aCount = hasS ? 1 : Math.random() < 0.65 ? 2 : 1;
      for (let k = 0; k < aCount; k++) {
        pools[p.id].push(3 + Math.floor(Math.random() * 3));
      }
      // 3. B-tier (ranks 6-9): 2 to 3 per position
      const bCount = 2 + (Math.random() < 0.5 ? 1 : 0);
      for (let k = 0; k < bCount; k++) {
        pools[p.id].push(6 + Math.floor(Math.random() * 4));
      }
      // 4. C-tier (ranks 10-13): 4 per position
      for (let k = 0; k < 4; k++) {
        pools[p.id].push(10 + Math.floor(Math.random() * 4));
      }
      // 5. D-tier (ranks 14-16): 8 per position (guarantees pool never runs empty even on heavy runs)
      for (let k = 0; k < 8; k++) {
        pools[p.id].push(14 + Math.floor(Math.random() * 3));
      }
      pools[p.id].sort((a, b) => a - b);
    }

    // Deep-clone rosters
    const rosters = {};
    for (const id of draftOrder) {
      rosters[id] = {};
      for (const p of POSITIONS) {
        rosters[id][p.id] = rostersAfterRetirements[id] && rostersAfterRetirements[id][p.id]
          ? { ...rostersAfterRetirements[id][p.id] }
          : null;
      }
    }

    return {
      isOffseason: true,
      totalRounds,
      order: draftOrder.slice(),
      userTeamId,
      pickOrder,
      currentPickIdx: 0,
      pools,
      posDraftedCount,
      rosters,
      history: [],
      completed: false,
      starCount: numStars,
    };
  }

  function autoCompleteDraft(draft) {
    while (!draft.completed) {
      const slot = draft.pickOrder[draft.currentPickIdx];
      const posId = pickCpuPosition(draft, slot.teamId);
      makeDraftPick(draft, posId);
    }
    return draft.rosters;
  }

  function generateRandomizedRosters(teamIds) {
    const draft = createDraftState(teamIds, teamIds[0]);
    return autoCompleteDraft(draft);
  }

  // =========================================================================
  // Gameplay & CPU-Sim Modifiers from Drafted Position Groups
  // =========================================================================
  function computeMatchupModifiers(offRoster, defRoster) {
    const qbR = offRoster?.QB?.rank || 8.5;
    const rbR = offRoster?.RB?.rank || 8.5;
    const wrR = offRoster?.WR?.rank || 8.5;
    const olR = offRoster?.OL?.rank || 8.5;

    const dlR = defRoster?.DL?.rank || 8.5;
    const lbR = defRoster?.LB?.rank || 8.5;
    const cbR = defRoster?.CB?.rank || 8.5;
    const sR = defRoster?.S?.rank || 8.5;

    const sQB = rankToScore(qbR);
    const sRB = rankToScore(rbR);
    const sWR = rankToScore(wrR);
    const sOL = rankToScore(olR);
    const sDL = rankToScore(dlR);
    const sLB = rankToScore(lbR);
    const sCB = rankToScore(cbR);
    const sS = rankToScore(sR);

    const arch = QB_ARCHETYPES[offRoster?.QB?.archetype] || QB_ARCHETYPES.BALANCED;

    return {
      // On-field user offense modifiers
      throwSpeedMult: clamp(1 + sQB * 0.14 + arch.arm, 0.82, 1.22),
      targetForgivenessMult: clamp(1 + sQB * 0.10 + arch.acc + sWR * 0.11, 0.80, 1.24),
      readDelayDelta: -sQB * 0.18,
      qbScrambleSpeedMult: clamp(1 + sQB * 0.08 + arch.scr, 0.84, 1.22),
      qbFumbleMult: clamp(1 - sQB * 0.25, 0.65, 1.35),

      rbYardsMult: clamp(1 + sRB * 0.24 + sOL * 0.10 - sDL * 0.12 - sLB * 0.10, 0.68, 1.42),
      rbExplosiveMult: clamp(1 + sRB * 0.28 - sS * 0.12, 0.65, 1.40),
      rbFumbleMult: clamp(1 - sRB * 0.32, 0.55, 1.40),

      wrSpeedMult: clamp(1 + sWR * 0.09, 0.90, 1.10),
      wrYacMult: clamp(1 + sWR * 0.26 - sS * 0.10 - sLB * 0.08, 0.70, 1.38),
      wrPressReleaseDelta: sWR * 0.14,

      // Pocket timer net delta (OL vs DL)
      sackTimeDelta: clamp(sOL * 0.68 - sDL * 0.68, -1.15, 1.15),

      // On-field opponent defense modifiers
      lbZoneSpeedMult: clamp(1 + sLB * 0.14, 0.84, 1.16),
      lbZoneRadiusMult: clamp(1 + sLB * 0.16, 0.82, 1.18),
      cbPressDelta: clamp(sCB * 0.15 - sWR * 0.12, -0.22, 0.22),
      cbTightnessMult: clamp(1 - sCB * 0.18 + sWR * 0.08, 0.76, 1.24),
      cbIntMult: clamp(1 + sCB * 0.28 + sS * 0.10 - sQB * 0.10, 0.65, 1.45),
      cbCoverageShift: clamp(sCB * 0.15 - sWR * 0.10, -0.20, 0.20),
      sBallTrackDelta: clamp(sS * 0.15, -0.14, 0.16),
      sDeepSpeedMult: clamp(1 + sS * 0.12, 0.86, 1.14),

      // CPU Drive Simulator modifiers (when `offRoster` is CPU offense vs `defRoster` defense)
      cpuDriveMod: {
        runMeanDelta: sRB * 0.85 + sOL * 0.45 - sDL * 0.65 - sLB * 0.55,
        passCompDelta: sQB * 0.065 + sWR * 0.045 - sCB * 0.065 - sS * 0.035,
        passMeanDelta: sQB * 1.1 + sWR * 1.0 - sCB * 0.95 - sS * 0.85,
        explosiveDelta: (sWR * 0.03 + sRB * 0.02 - sS * 0.035 - sCB * 0.015),
        turnoverDelta: (-sQB * 0.008 - sRB * 0.005 + sCB * 0.010 + sS * 0.008 + sDL * 0.005),
        sackDelta: (-sOL * 0.022 + sDL * 0.026 + sLB * 0.010),
      },
    };
  }

  // =========================================================================
  // Empty Stat Ledger & Box Score Helpers
  // =========================================================================
  function createEmptyTeamStats() {
    return {
      games: 0,
      qbComp: 0,
      qbAtt: 0,
      qbPassYards: 0,
      qbPassTds: 0,
      qbInts: 0,
      qbRushAtt: 0,
      qbRushYards: 0,
      qbRushTds: 0,
      qbFumbles: 0,
      rbAtt: 0,
      rbYards: 0,
      rbTds: 0,
      rbFumbles: 0,
      recCatches: 0,
      recYards: 0,
      recYac: 0,
      recTds: 0,
      recFumbles: 0,
      defTurnovers: 0,
      defYardsAllowed: 0,
      defPointsAllowed: 0,
      defSacks: 0,
      fgMade: 0,
      fgAtt: 0,
      patMade: 0,
      patAtt: 0,
      punts: 0,
      puntYards: 0,
    };
  }

  function mergeBoxScoreIntoSeasonStats(seasonStats, teamId, box) {
    if (!seasonStats[teamId]) seasonStats[teamId] = createEmptyTeamStats();
    const s = seasonStats[teamId];
    s.games += 1;
    s.qbComp += box.qbComp || 0;
    s.qbAtt += box.qbAtt || 0;
    s.qbPassYards += Math.round(box.qbPassYards || 0);
    s.qbPassTds += box.qbPassTds || 0;
    s.qbInts += box.qbInts || 0;
    s.qbRushAtt += box.qbRushAtt || 0;
    s.qbRushYards += Math.round(box.qbRushYards || 0);
    s.qbRushTds += box.qbRushTds || 0;
    s.qbFumbles += box.qbFumbles || 0;
    s.rbAtt += box.rbAtt || 0;
    s.rbYards += Math.round(box.rbYards || 0);
    s.rbTds += box.rbTds || 0;
    s.rbFumbles += box.rbFumbles || 0;
    s.recCatches += box.recCatches || 0;
    s.recYards += Math.round(box.recYards || 0);
    s.recYac += Math.round(box.recYac || 0);
    s.recTds += box.recTds || 0;
    s.recFumbles += box.recFumbles || 0;
    s.defTurnovers += box.defTurnovers || 0;
    s.defYardsAllowed += Math.round(box.defYardsAllowed || 0);
    s.defPointsAllowed += Math.round(box.defPointsAllowed || 0);
    s.defSacks += box.defSacks || 0;
    s.fgMade += box.fgMade || 0;
    s.fgAtt += box.fgAtt || 0;
    s.patMade += box.patMade || 0;
    s.patAtt += box.patAtt || 0;
    s.punts += box.punts || 0;
    s.puntYards += Math.round(box.puntYards || 0);
  }

  // =========================================================================
  // CPU-vs-CPU Full-Game Simulator (scaled to quarterLengthMin!)
  // =========================================================================
  function simulateTeamHalfOrGameOffense(offRoster, defRoster, drives, windMph) {
    const mod = computeMatchupModifiers(offRoster, defRoster).cpuDriveMod;
    const arch = QB_ARCHETYPES[offRoster?.QB?.archetype] || QB_ARCHETYPES.BALANCED;
    const windPenalty = windMph > 0 ? Math.min(0.14, windMph * 0.0045) : 0;

    const compProb = clamp(0.63 + mod.passCompDelta - windPenalty, 0.44, 0.80);
    const passYdsPerComp = clamp(11.0 + mod.passMeanDelta * 0.65 - windMph * 0.05, 7.5, 15.5);
    const runYpc = clamp(4.25 + mod.runMeanDelta * 0.65, 2.5, 6.4);
    const intProb = clamp(0.025 + mod.turnoverDelta * 0.75, 0.008, 0.065);
    const fumbleProb = clamp(0.012 + mod.turnoverDelta * 0.35, 0.004, 0.035);
    const sackProb = clamp(0.06 + mod.sackDelta, 0.02, 0.13);
    const fgAcc = clamp(0.84 - windMph * 0.006, 0.62, 0.92);

    const qbScrambleRate = clamp(0.08 + arch.scr * 0.45, 0.04, 0.22);

    const box = createEmptyTeamStats();
    let points = 0;

    for (let d = 0; d < drives; d++) {
      let yd = 25;
      let down = 1;
      let toGo = 10;
      let driveEnded = false;
      let safetyGuard = 0;

      while (!driveEnded && safetyGuard < 22) {
        safetyGuard++;
        if (down === 4) {
          const fgDist = 100 - yd + 17;
          if (fgDist <= 56 && Math.random() < 0.86) {
            box.fgAtt += 1;
            const distPenalty = Math.max(0, (fgDist - 35) * 0.011);
            if (Math.random() < clamp(fgAcc - distPenalty, 0.35, 0.96)) {
              box.fgMade += 1;
              points += 3;
            }
            driveEnded = true;
            break;
          } else {
            box.punts += 1;
            box.puntYards += Math.round(randRange(38, 50) - windMph * 0.2);
            driveEnded = true;
            break;
          }
        }

        const passBias = clamp(0.56 - windPenalty * 0.6, 0.42, 0.68);
        const isPass = Math.random() < passBias;

        if (isPass) {
          // Sack check
          if (Math.random() < sackProb) {
            const loss = Math.round(randRange(4, 9));
            yd = Math.max(1, yd - loss);
            toGo += loss;
            down += 1;
            box.qbRushAtt += 1;
            box.qbRushYards -= loss;
            box._sacksTaken = (box._sacksTaken || 0) + 1;
            continue;
          }
          // QB Scramble check
          if (Math.random() < qbScrambleRate) {
            box.qbRushAtt += 1;
            const scrYds = Math.min(
              100 - yd,
              Math.round(clamp(randRange(-1, 10) * (1 + arch.scr * 1.5), -2, 24))
            );
            if (Math.random() < fumbleProb * 1.3) {
              box.qbFumbles += 1;
              driveEnded = true;
              break;
            }
            box.qbRushYards += scrYds;
            yd += scrYds;
            if (yd >= 100) {
              box.qbRushTds += 1;
              points += 6;
              box.patAtt += 1;
              if (Math.random() < clamp(0.95 - windMph * 0.003, 0.82, 0.97)) {
                box.patMade += 1;
                points += 1;
              }
              driveEnded = true;
              break;
            }
            if (scrYds >= toGo) {
              down = 1;
              toGo = Math.min(10, 100 - yd);
            } else {
              down += 1;
              toGo = Math.max(1, toGo - scrYds);
            }
            continue;
          }

          // Pass attempt
          box.qbAtt += 1;
          if (Math.random() < intProb) {
            box.qbInts += 1;
            driveEnded = true;
            break;
          }
          if (Math.random() < compProb) {
            const explosive = Math.random() < clamp(0.09 + mod.explosiveDelta, 0.03, 0.22);
            const rawYds = explosive
              ? Math.round(randRange(18, 42))
              : Math.round(clamp(randRange(2, passYdsPerComp * 1.75), 1, 24));
            const gained = Math.min(100 - yd, rawYds);
            const yac = Math.round(gained * randRange(0.22, 0.48));
            box.qbComp += 1;
            box.qbPassYards += gained;
            box.recCatches += 1;
            box.recYards += gained;
            box.recYac += yac;

            if (Math.random() < fumbleProb * 0.55) {
              box.recFumbles += 1;
              driveEnded = true;
              break;
            }

            yd += gained;
            if (yd >= 100) {
              box.qbPassTds += 1;
              box.recTds += 1;
              points += 6;
              box.patAtt += 1;
              if (Math.random() < clamp(0.95 - windMph * 0.003, 0.82, 0.97)) {
                box.patMade += 1;
                points += 1;
              }
              driveEnded = true;
              break;
            }
            if (gained >= toGo) {
              down = 1;
              toGo = Math.min(10, 100 - yd);
            } else {
              down += 1;
              toGo = Math.max(1, toGo - gained);
            }
          } else {
            down += 1;
          }
        } else {
          // RB Run
          box.rbAtt += 1;
          if (Math.random() < fumbleProb) {
            box.rbFumbles += 1;
            driveEnded = true;
            break;
          }
          const explosive = Math.random() < clamp(0.065 + mod.explosiveDelta * 0.7, 0.02, 0.16);
          const rawYds = explosive
            ? Math.round(randRange(12, 28))
            : Math.round(clamp(randRange(-1, runYpc * 2.05), -2, 14));
          const gained = Math.min(100 - yd, rawYds);
          box.rbYards += gained;
          yd += gained;
          if (yd >= 100) {
            box.rbTds += 1;
            points += 6;
            box.patAtt += 1;
            if (Math.random() < clamp(0.95 - windMph * 0.003, 0.82, 0.97)) {
              box.patMade += 1;
              points += 1;
            }
            driveEnded = true;
            break;
          }
          if (gained >= toGo) {
            down = 1;
            toGo = Math.min(10, 100 - yd);
          } else {
            down += 1;
            toGo = Math.max(1, toGo - gained);
          }
        }
      }
    }

    return { points, box };
  }

  function simulateCpuGame(homeId, awayId, rosters, { quarterLengthMin = 10, weather = null, isPlayoff = false } = {}) {
    const homeRoster = rosters[homeId];
    const awayRoster = rosters[awayId];
    const windMph = weather && weather.mode !== 'off' ? weather.mph || 10 : 0;

    // Scale number of drives per team to quarter length (~11 drives for 15 min, ~8 for 10 min, ~4-5 for 5 min)
    const baseDrives = Math.max(3, Math.round((quarterLengthMin / 15) * 11 + randRange(-0.8, 0.8)));

    const homeRes = simulateTeamHalfOrGameOffense(homeRoster, awayRoster, baseDrives, windMph);
    const awayRes = simulateTeamHalfOrGameOffense(awayRoster, homeRoster, baseDrives, windMph);

    let homeScore = homeRes.points;
    let awayScore = awayRes.points;
    let ot = false;

    // Overtime if tied
    if (homeScore === awayScore) {
      ot = true;
      const maxOtRounds = isPlayoff ? 6 : 1;
      for (let r = 0; r < maxOtRounds && homeScore === awayScore; r++) {
        const hOt = simulateTeamHalfOrGameOffense(homeRoster, awayRoster, 1, windMph);
        const aOt = simulateTeamHalfOrGameOffense(awayRoster, homeRoster, 1, windMph);
        homeScore += hOt.points;
        awayScore += aOt.points;
        for (const k of Object.keys(homeRes.box)) {
          if (typeof homeRes.box[k] === 'number' && typeof hOt.box[k] === 'number') {
            homeRes.box[k] += hOt.box[k];
          }
          if (typeof awayRes.box[k] === 'number' && typeof aOt.box[k] === 'number') {
            awayRes.box[k] += aOt.box[k];
          }
        }
      }
      // Guarantee winner in playoffs even after 6 OT rounds
      if (isPlayoff && homeScore === awayScore) {
        if (Math.random() < 0.5) {
          homeScore += 3;
          homeRes.box.fgMade += 1;
          homeRes.box.fgAtt += 1;
        } else {
          awayScore += 3;
          awayRes.box.fgMade += 1;
          awayRes.box.fgAtt += 1;
        }
      }
    }

    // Fill defensive allowed stats symmetrically
    const homeOffYds = homeRes.box.qbPassYards + homeRes.box.qbRushYards + homeRes.box.rbYards;
    const awayOffYds = awayRes.box.qbPassYards + awayRes.box.qbRushYards + awayRes.box.rbYards;
    const homeTOs = homeRes.box.qbInts + homeRes.box.qbFumbles + homeRes.box.rbFumbles + homeRes.box.recFumbles;
    const awayTOs = awayRes.box.qbInts + awayRes.box.qbFumbles + awayRes.box.rbFumbles + awayRes.box.recFumbles;

    homeRes.box.defTurnovers = awayTOs;
    homeRes.box.defYardsAllowed = Math.max(0, awayOffYds);
    homeRes.box.defPointsAllowed = awayScore;
    homeRes.box.defSacks = awayRes.box._sacksTaken || 0;

    awayRes.box.defTurnovers = homeTOs;
    awayRes.box.defYardsAllowed = Math.max(0, homeOffYds);
    awayRes.box.defPointsAllowed = homeScore;
    awayRes.box.defSacks = homeRes.box._sacksTaken || 0;

    delete homeRes.box._sacksTaken;
    delete awayRes.box._sacksTaken;

    return {
      homeScore,
      awayScore,
      ot,
      homeBox: homeRes.box,
      awayBox: awayRes.box,
    };
  }

  // =========================================================================
  // Standings, Tiebreakers (Win% -> H2H -> Point Diff -> PF) & 12-Team Playoffs
  // =========================================================================
  function computeStandings(schedule) {
    const League = global.QBSeasonLeague;
    const rows = {};
    for (const t of League.TEAMS) {
      rows[t.id] = {
        teamId: t.id,
        conference: t.conference,
        division: t.division,
        w: 0,
        l: 0,
        t: 0,
        pf: 0,
        pa: 0,
        diff: 0,
        winPct: 0,
        h2h: {}, // oppId -> { w, l, t }
      };
    }

    for (const wk of schedule) {
      for (const g of wk.games) {
        if (!g.played) continue;
        const h = rows[g.home];
        const a = rows[g.away];
        h.pf += g.homeScore;
        h.pa += g.awayScore;
        a.pf += g.awayScore;
        a.pa += g.homeScore;

        if (!h.h2h[g.away]) h.h2h[g.away] = { w: 0, l: 0, t: 0 };
        if (!a.h2h[g.home]) a.h2h[g.home] = { w: 0, l: 0, t: 0 };

        if (g.homeScore > g.awayScore) {
          h.w += 1;
          a.l += 1;
          h.h2h[g.away].w += 1;
          a.h2h[g.home].l += 1;
        } else if (g.awayScore > g.homeScore) {
          a.w += 1;
          h.l += 1;
          a.h2h[g.home].w += 1;
          h.h2h[g.away].l += 1;
        } else {
          h.t += 1;
          a.t += 1;
          h.h2h[g.away].t += 1;
          a.h2h[g.home].t += 1;
        }
      }
    }

    for (const r of Object.values(rows)) {
      const gp = r.w + r.l + r.t;
      r.winPct = gp > 0 ? (r.w + r.t * 0.5) / gp : 0;
      r.diff = r.pf - r.pa;
    }

    return rows;
  }

  function compareStandingsRows(a, b) {
    if (Math.abs(b.winPct - a.winPct) > 1e-6) return b.winPct - a.winPct;
    // Tiebreaker 1: Head-to-head record
    const ab = a.h2h[b.teamId];
    if (ab) {
      const gp = ab.w + ab.l + ab.t;
      if (gp > 0) {
        const pct = (ab.w + ab.t * 0.5) / gp;
        if (Math.abs(pct - 0.5) > 1e-6) return pct > 0.5 ? -1 : 1;
      }
    }
    // Tiebreaker 2: Point differential
    if (b.diff !== a.diff) return b.diff - a.diff;
    // Tiebreaker 3: Points For
    if (b.pf !== a.pf) return b.pf - a.pf;
    return a.teamId.localeCompare(b.teamId);
  }

  function getConferenceSeeds(schedule, confId) {
    const League = global.QBSeasonLeague;
    const rows = computeStandings(schedule);
    const conf = League.CONFERENCES.find((c) => c.id === confId);
    const divWinners = [];
    const others = [];

    for (const div of conf.divisions) {
      const divRows = League.TEAMS.filter((t) => t.division === div.id)
        .map((t) => rows[t.id])
        .sort(compareStandingsRows);
      divWinners.push(divRows[0]);
      others.push(...divRows.slice(1));
    }

    divWinners.sort(compareStandingsRows);
    others.sort(compareStandingsRows);

    // Seeds 1 & 2 = Division winners (get Bye); Seeds 3..6 = top 4 remaining
    return [...divWinners, ...others.slice(0, 4)].map((r, idx) => ({
      seed: idx + 1,
      teamId: r.teamId,
      isDivWinner: idx < 2,
      row: r,
    }));
  }

  function createPlayoffs(schedule) {
    const League = global.QBSeasonLeague;
    const glSeeds = getConferenceSeeds(schedule, 'great_lakes');
    const hlSeeds = getConferenceSeeds(schedule, 'heartland');

    function makeGame(id, round, conf, homeSeedObj, awaySeedObj, isSuperbOwl = false) {
      return {
        id,
        round, // 1=Wild Card, 2=Divisional, 3=Conf Champ, 4=Superb Owl
        conference: conf,
        home: homeSeedObj.teamId,
        away: awaySeedObj.teamId,
        homeSeed: homeSeedObj.seed,
        awaySeed: awaySeedObj.seed,
        isSuperbOwl,
        weather: League.rollGameWeather(homeSeedObj.teamId, 16 + round, isSuperbOwl),
        played: false,
        homeScore: null,
        awayScore: null,
        ot: false,
        winner: null,
        winnerSeed: null,
      };
    }

    return {
      round: 1,
      seeds: {
        great_lakes: glSeeds,
        heartland: hlSeeds,
      },
      rounds: {
        1: [
          makeGame('po_r1_gl_1', 1, 'great_lakes', glSeeds[2], glSeeds[5]), // #3 vs #6
          makeGame('po_r1_gl_2', 1, 'great_lakes', glSeeds[3], glSeeds[4]), // #4 vs #5
          makeGame('po_r1_hl_1', 1, 'heartland', hlSeeds[2], hlSeeds[5]),
          makeGame('po_r1_hl_2', 1, 'heartland', hlSeeds[3], hlSeeds[4]),
        ],
        2: [],
        3: [],
        4: [],
      },
      champion: null,
    };
  }

  function advancePlayoffsIfRoundComplete(playoffs) {
    const League = global.QBSeasonLeague;
    const r = playoffs.round;
    const games = playoffs.rounds[r] || [];
    if (games.length === 0 || !games.every((g) => g.played)) return false;

    function makeGame(id, round, conf, homeObj, awayObj, isSuperbOwl = false) {
      return {
        id,
        round,
        conference: conf,
        home: homeObj.teamId,
        away: awayObj.teamId,
        homeSeed: homeObj.seed,
        awaySeed: awayObj.seed,
        isSuperbOwl,
        weather: League.rollGameWeather(homeObj.teamId, 16 + round, isSuperbOwl),
        played: false,
        homeScore: null,
        awayScore: null,
        ot: false,
        winner: null,
        winnerSeed: null,
      };
    }

    if (r === 1) {
      // NFL Re-Seeding: #1 plays lowest remaining seed (highest seed number), #2 plays the other
      const next = [];
      for (const conf of ['great_lakes', 'heartland']) {
        const seeds = playoffs.seeds[conf];
        const winners = games
          .filter((g) => g.conference === conf)
          .map((g) => ({ teamId: g.winner, seed: g.winnerSeed }))
          .sort((a, b) => a.seed - b.seed); // [higher seed (smaller #), lower seed (larger #)]
        const highRem = winners[0];
        const lowRem = winners[1];
        next.push(makeGame(`po_r2_${conf}_1`, 2, conf, seeds[0], lowRem)); // #1 vs lowest remaining
        next.push(makeGame(`po_r2_${conf}_2`, 2, conf, seeds[1], highRem)); // #2 vs higher remaining
      }
      playoffs.rounds[2] = next;
      playoffs.round = 2;
      return true;
    }

    if (r === 2) {
      const next = [];
      for (const conf of ['great_lakes', 'heartland']) {
        const winners = games
          .filter((g) => g.conference === conf)
          .map((g) => ({ teamId: g.winner, seed: g.winnerSeed }))
          .sort((a, b) => a.seed - b.seed);
        // Higher seed hosts Conference Championship
        next.push(makeGame(`po_r3_${conf}`, 3, conf, winners[0], winners[1]));
      }
      playoffs.rounds[3] = next;
      playoffs.round = 3;
      return true;
    }

    if (r === 3) {
      const glChamp = games.find((g) => g.conference === 'great_lakes');
      const hlChamp = games.find((g) => g.conference === 'heartland');
      playoffs.rounds[4] = [
        makeGame(
          'po_r4_superb_owl',
          4,
          'superb_owl',
          { teamId: glChamp.winner, seed: glChamp.winnerSeed },
          { teamId: hlChamp.winner, seed: hlChamp.winnerSeed },
          true
        ),
      ];
      playoffs.round = 4;
      return true;
    }

    if (r === 4) {
      playoffs.champion = games[0].winner;
      return true;
    }

    return false;
  }

  // =========================================================================
  // Multi-Slot LocalStorage Persistence (with Trophy Case & Delete Support)
  // =========================================================================
  function createEmptySlots() {
    const slots = {};
    for (const id of SLOT_IDS) {
      slots[id] = {
        slotId: id,
        trophyCase: [],
        activeSeason: null,
        offseason: null,
        updatedAt: null,
      };
    }
    return slots;
  }

  const SeasonStorage = {
    loadAll() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return createEmptySlots();
        const parsed = JSON.parse(raw);
        const slots = createEmptySlots();
        for (const id of SLOT_IDS) {
          if (parsed && parsed[id]) {
            slots[id] = {
              slotId: id,
              trophyCase: Array.isArray(parsed[id].trophyCase) ? parsed[id].trophyCase : [],
              activeSeason: parsed[id].activeSeason || null,
              offseason: parsed[id].offseason || null,
              updatedAt: parsed[id].updatedAt || null,
            };
          }
        }
        return slots;
      } catch (_e) {
        return createEmptySlots();
      }
    },

    saveAll(slots) {
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
        return true;
      } catch (_e) {
        return false;
      }
    },

    saveSlot(slotId, slotData) {
      const all = this.loadAll();
      all[slotId] = {
        slotId,
        trophyCase: Array.isArray(slotData.trophyCase) ? slotData.trophyCase : [],
        activeSeason: slotData.activeSeason || null,
        offseason: slotData.offseason || null,
        updatedAt: Date.now(),
      };
      return this.saveAll(all);
    },

    deleteSlot(slotId) {
      const all = this.loadAll();
      all[slotId] = {
        slotId,
        trophyCase: [],
        activeSeason: null,
        offseason: null,
        updatedAt: null,
      };
      return this.saveAll(all);
    },
  };

  global.QBSeasonEngine = {
    POSITIONS,
    QB_ARCHETYPES,
    SLOT_IDS,
    rankToScore,
    rankToGrade,
    avgRankToDraftGrade,
    computeTeamOverall,
    computeSideOverall,
    applyTeamHandicap,
    applyLeagueHandicaps,
    createDraftState,
    getAllowedPositionsForPick,
    makeDraftPick,
    pickCpuPosition,
    autoCompleteDraft,
    generateRandomizedRosters,
    computeOffseasonDraftOrder,
    rollOffseasonRetirements,
    createOffseasonDraftState,
    computeMatchupModifiers,
    createEmptyTeamStats,
    mergeBoxScoreIntoSeasonStats,
    simulateCpuGame,
    computeStandings,
    compareStandingsRows,
    getConferenceSeeds,
    createPlayoffs,
    advancePlayoffsIfRoundComplete,
    SeasonStorage,
  };
})(window);
