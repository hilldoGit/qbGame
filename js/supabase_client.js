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

  global.QBSupabase = {
    URL: SUPABASE_URL,
    PUBLISHABLE_KEY: SUPABASE_PUBLISHABLE_KEY,
    getClient,
    ensureSession,
    renameOnlineUser,
  };
})(window);
