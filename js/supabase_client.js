(function (global) {
  'use strict';

  // Public Supabase project configuration (safe for frontend; protected by RLS)
  const SUPABASE_URL = 'https://aykootfocyluwqcgmtrc.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_hCPFCpbgxzJ7Hj6FrR5pfw_WwEbDxVw';

  let clientInstance = null;

  function getClient() {
    if (clientInstance) return clientInstance;
    if (!global.supabase || typeof global.supabase.createClient !== 'function') {
      return null;
    }
    clientInstance = global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
    return clientInstance;
  }

  /**
   * Ensures the browser has a persistent anonymous Supabase session (auth.uid())
   * so RLS policies can enforce commissioner & member ownership without passwords.
   */
  async function ensureSession() {
    const client = getClient();
    if (!client) {
      throw new Error('Supabase JS library not loaded');
    }
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (sessionData && sessionData.session) {
      return sessionData.session;
    }
    const { data, error } = await client.auth.signInAnonymously();
    if (error) throw error;
    return data.session;
  }

  /**
   * Renames the current online user across localStorage, all joined leagues,
   * and all online 1v1 matches (home or away).
   */
  async function renameOnlineUser(userId, rawName) {
    const clean = String(rawName || '').trim().slice(0, 24);
    if (!clean) throw new Error('Please enter a valid display name.');
    try {
      global.localStorage.setItem('qbGame.onlineDisplayName', clean);
    } catch (_e) {
      // Ignore storage errors
    }
    const client = getClient();
    if (client && userId) {
      const [m1, m2, m3] = await Promise.all([
        client.from('league_members').update({ display_name: clean }).eq('user_id', userId),
        client.from('online_matches').update({ home_name: clean }).eq('home_user_id', userId),
        client.from('online_matches').update({ away_name: clean }).eq('away_user_id', userId),
      ]);
      if (m1.error) throw m1.error;
      if (m2.error) throw m2.error;
      if (m3.error) throw m3.error;
    }
    return clean;
  }

  /**
   * Checks if the current browser already has an active Supabase session and belongs
   * to at least one online league (without creating a new anonymous session).
   */
  async function getActiveOnlineLeagueSummary() {
    const client = getClient();
    if (!client) return null;
    const { data: sessionData } = await client.auth.getSession();
    const userId = sessionData && sessionData.session && sessionData.session.user
      ? sessionData.session.user.id
      : null;
    if (!userId) return null;

    const { data: mems, error: memErr } = await client
      .from('league_members')
      .select('league_id, team_id, display_name, is_commissioner')
      .eq('user_id', userId);
    if (memErr || !mems || mems.length === 0) return null;

    const ids = mems.map((m) => m.league_id);
    const { data: leagues, error: lgErr } = await client
      .from('leagues')
      .select('id, code, name, status, current_week, league_state, updated_at')
      .in('id', ids)
      .order('updated_at', { ascending: false });
    if (lgErr || !leagues || leagues.length === 0) return null;

    const memByLeague = {};
    for (const m of mems) memByLeague[m.league_id] = m;

    // Prioritize active leagues (draft / regular_season / playoffs / lobby) over completed ones
    const active =
      leagues.find((l) => l.status !== 'complete') || leagues[0];
    const mem = memByLeague[active.id];
    let isMyDraftPick = false;
    if (active.status === 'draft' && active.league_state && active.league_state.draft) {
      const d = active.league_state.draft;
      const slot = !d.completed && d.pickOrder ? d.pickOrder[d.currentPickIdx] : null;
      isMyDraftPick = Boolean(slot && mem && slot.teamId === mem.team_id);
    }

    return {
      leagueId: active.id,
      code: active.code,
      name: active.name,
      status: active.status,
      currentWeek: active.current_week || 1,
      teamId: mem ? mem.team_id : 'chi',
      displayName: mem ? mem.display_name : '',
      isMyDraftPick,
      totalLeagues: leagues.length,
    };
  }

  const ONLINE_ACTIVE_CACHE_KEY = 'qbGame.onlineActiveCache.v1';

  function getCachedOnlineActiveItems() {
    try {
      const raw = global.localStorage.getItem(ONLINE_ACTIVE_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch (_e) {
      return null;
    }
  }

  function _saveCachedOnlineActiveItems(items) {
    try {
      global.localStorage.setItem(ONLINE_ACTIVE_CACHE_KEY, JSON.stringify(items || []));
    } catch (_e) {
      // Ignore storage errors
    }
  }

  function _loadHiddenMatchIds() {
    try {
      const raw = global.localStorage.getItem('qbGame.hiddenMatches');
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_e) {
      return new Set();
    }
  }

  /**
   * Fetches all active online items (1v1 matches + shared leagues) for the current
   * browser session without creating a new anonymous session, and caches them locally
   * so the Main Menu Continue Strip can render immediately without layout shift.
   */
  async function getOnlineActiveItems() {
    const client = getClient();
    if (!client) return [];
    const { data: sessionData } = await client.auth.getSession();
    const userId =
      sessionData && sessionData.session && sessionData.session.user
        ? sessionData.session.user.id
        : null;
    if (!userId) {
      _saveCachedOnlineActiveItems([]);
      return [];
    }

    const items = [];
    const hiddenMatches = _loadHiddenMatchIds();
    const activeMatchByLeagueGameId = Object.create(null);

    const _playoffRoundShort = (weekNum) => {
      const r = Math.max(1, (weekNum || 17) - 16);
      if (r === 1) return 'Wild Card';
      if (r === 2) return 'Divisional';
      if (r === 3) return 'Conf. Champ';
      return 'Superb Owl';
    };

    const _teamAbbr = (teamId) => {
      if (!teamId) return 'OPP';
      const lib = global.QBSeasonLeague;
      if (lib && typeof lib.getTeam === 'function') {
        const t = lib.getTeam(teamId);
        if (t && t.abbr) return t.abbr;
      }
      return String(teamId).toUpperCase();
    };

    // 1. Active / Waiting Online 1v1 Matches
    try {
      const { data: matches } = await client
        .from('online_matches')
        .select('id, code, league_game_id, status, home_user_id, away_user_id, home_name, away_name, home_team_id, away_team_id, game_state, updated_at')
        .or(`home_user_id.eq.${userId},away_user_id.eq.${userId}`)
        .in('status', ['active', 'waiting'])
        .order('updated_at', { ascending: false })
        .limit(12);

      for (const m of matches || []) {
        const role =
          m.home_user_id === userId ? 'home' : m.away_user_id === userId ? 'away' : 'watcher';
        const gs = m.game_state || {};
        const isMyTurn = m.status === 'active' && gs.possession === role;
        const isHidden = hiddenMatches.has(m.id);
        if (m.league_game_id) {
          activeMatchByLeagueGameId[m.league_game_id] = {
            match: m,
            isMyTurn,
            isHidden,
          };
        }
        if (isHidden) continue;
        const oppName = role === 'home' ? m.away_name || 'Waiting for P2' : m.home_name || 'Host';
        const myTeamId = role === 'home' ? m.home_team_id : m.away_team_id || m.home_team_id;
        const score = `${gs.homeScore || 0}–${gs.awayScore || 0}`;
        const q = gs.quarter || 1;
        const s = Math.max(0, Math.ceil(gs.clockSec || 0));
        const clk = `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
        items.push({
          kind: 'online_match',
          id: m.id,
          code: m.code,
          teamId: myTeamId || 'chi',
          title: `1v1 vs ${oppName}`,
          subtitle:
            m.status === 'waiting'
              ? `Code ${m.code} • Waiting for opponent`
              : `Q${q} ${clk} • Score ${score} • Code ${m.code}`,
          urgent: isMyTurn,
          urgentLabel: isMyTurn ? 'YOUR TURN' : null,
          urgentKind: isMyTurn ? 'turn' : null,
          updatedAt: Date.parse(m.updated_at || '') || 0,
        });
      }
    } catch (_e) {
      // Ignore transient match query errors
    }

    // 2. Active Online Shared Leagues (draft picks + playable weekly/playoff games)
    try {
      const { data: mems } = await client
        .from('league_members')
        .select('league_id, team_id, display_name, is_commissioner')
        .eq('user_id', userId);

      if (mems && mems.length > 0) {
        const ids = mems.map((m) => m.league_id);
        const { data: leagues } = await client
          .from('leagues')
          .select('id, code, name, status, current_week, league_state, updated_at')
          .in('id', ids)
          .neq('status', 'complete')
          .order('updated_at', { ascending: false });

        const memByLeague = {};
        for (const m of mems) memByLeague[m.league_id] = m;

        // Batch-fetch open games for any leagues currently in regular_season or playoffs
        const activeSeasonLeagueIds = (leagues || [])
          .filter((lg) => lg.status === 'regular_season' || lg.status === 'playoffs')
          .map((lg) => lg.id);
        const openGamesByLeague = Object.create(null);

        if (activeSeasonLeagueIds.length > 0) {
          try {
            const { data: openGames } = await client
              .from('league_games')
              .select('id, league_id, week, home_team_id, away_team_id, status, is_h2h, home_submitted_by, away_submitted_by')
              .in('league_id', activeSeasonLeagueIds)
              .neq('status', 'final');

            for (const g of openGames || []) {
              if (!openGamesByLeague[g.league_id]) openGamesByLeague[g.league_id] = [];
              openGamesByLeague[g.league_id].push(g);
            }
          } catch (_e) {
            // Non-fatal: still render league cards without game availability
          }
        }

        for (const lg of leagues || []) {
          const mem = memByLeague[lg.id];
          let isMyDraftPick = false;
          let urgent = false;
          let urgentLabel = null;
          let urgentKind = null;
          let subtitle = '';

          if (lg.status === 'lobby') {
            subtitle = `Lobby (Waiting to start) • Code ${lg.code}`;
          } else if (lg.status === 'draft') {
            if (lg.league_state && lg.league_state.draft) {
              const d = lg.league_state.draft;
              const slot = !d.completed && d.pickOrder ? d.pickOrder[d.currentPickIdx] : null;
              isMyDraftPick = Boolean(slot && mem && slot.teamId === mem.team_id);
            }
            urgent = isMyDraftPick;
            urgentLabel = isMyDraftPick ? 'YOUR PICK' : null;
            urgentKind = isMyDraftPick ? 'draft_pick' : null;
            subtitle = isMyDraftPick
              ? `Your draft pick is on the clock! • Code ${lg.code}`
              : `Async Snake Draft • Code ${lg.code}`;
          } else {
            const isPlayoffs = lg.status === 'playoffs' || (lg.current_week || 1) > 16;
            const weekLabel = isPlayoffs
              ? _playoffRoundShort(lg.current_week || 17)
              : `Week ${lg.current_week || 1}`;
            const myTeamId = mem ? mem.team_id : null;
            const lgGames = openGamesByLeague[lg.id] || [];
            const myGame = myTeamId
              ? lgGames.find(
                  (g) =>
                    g.week === lg.current_week &&
                    g.status !== 'final' &&
                    (g.home_team_id === myTeamId || g.away_team_id === myTeamId)
                )
              : null;

            if (myGame) {
              const isUserHome = myGame.home_team_id === myTeamId;
              const oppTeamId = isUserHome ? myGame.away_team_id : myGame.home_team_id;
              const oppLabel = `${isUserHome ? 'vs' : '@'} ${_teamAbbr(oppTeamId)}`;
              const alreadySubmitted = isUserHome
                ? Boolean(myGame.home_submitted_by)
                : Boolean(myGame.away_submitted_by);

              if (!myGame.is_h2h) {
                urgent = true;
                urgentLabel = 'GAME READY';
                urgentKind = 'league_game';
                subtitle = `${weekLabel} ${oppLabel} • Game ready to play`;
              } else {
                const linked = activeMatchByLeagueGameId[myGame.id];
                if (linked && !linked.isHidden) {
                  // Linked active H2H match is already shown as an online_match item above
                  subtitle = linked.isMyTurn
                    ? `${weekLabel} H2H ${oppLabel} • Your drive active`
                    : `${weekLabel} H2H ${oppLabel} • Waiting on opponent`;
                } else if (linked && linked.isHidden && linked.isMyTurn) {
                  urgent = true;
                  urgentLabel = 'YOUR TURN';
                  urgentKind = 'turn';
                  subtitle = `${weekLabel} H2H ${oppLabel} • Your drive!`;
                } else if (!alreadySubmitted) {
                  urgent = true;
                  urgentLabel = 'H2H READY';
                  urgentKind = 'league_game';
                  subtitle = `${weekLabel} H2H ${oppLabel} • Ready to play`;
                } else {
                  subtitle = `${weekLabel} H2H ${oppLabel} • Waiting on opponent`;
                }
              }
            } else {
              subtitle = isPlayoffs
                ? `${weekLabel} • Code ${lg.code}`
                : `${weekLabel} of 16 • Code ${lg.code}`;
            }
          }

          items.push({
            kind: 'online_league',
            id: lg.id,
            code: lg.code,
            teamId: mem ? mem.team_id : 'chi',
            title: lg.name,
            subtitle,
            urgent,
            urgentLabel,
            urgentKind,
            updatedAt: Date.parse(lg.updated_at || '') || 0,
          });
        }
      }
    } catch (_e) {
      // Ignore transient league query errors
    }

    _saveCachedOnlineActiveItems(items);
    return items;
  }

  /**
   * Submits a bug report or feature request via the hardened `submit_feedback`
   * Postgres RPC (parameterized SQL, server-side XSS/length validation, and rate limiting).
   */
  async function submitFeedback({ kind, title, description, contactName = '', contactEmail = '', appVersion = '' }) {
    const client = getClient();
    if (!client) {
      throw new Error('Unable to connect to feedback server. Please check your internet connection.');
    }
    await ensureSession();

    const ua =
      typeof navigator !== 'undefined' && navigator.userAgent
        ? String(navigator.userAgent).slice(0, 200)
        : '';

    const { data, error } = await client.rpc('submit_feedback', {
      p_kind: String(kind || '').trim().toLowerCase(),
      p_title: String(title || '').trim(),
      p_description: String(description || '').trim(),
      p_contact_name: String(contactName || '').trim() || null,
      p_contact_email: String(contactEmail || '').trim() || null,
      p_app_version: String(appVersion || '').trim() || null,
      p_user_agent: ua || null,
    });

    if (error) {
      throw new Error(error.message || 'Submission failed. Please try again.');
    }
    return data;
  }

  global.QBSupabase = {
    URL: SUPABASE_URL,
    PUBLISHABLE_KEY: SUPABASE_PUBLISHABLE_KEY,
    getClient,
    ensureSession,
    renameOnlineUser,
    getActiveOnlineLeagueSummary,
    getCachedOnlineActiveItems,
    getOnlineActiveItems,
    submitFeedback,
  };
})(window);
