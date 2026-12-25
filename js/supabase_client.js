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

  global.QBSupabase = {
    URL: SUPABASE_URL,
    PUBLISHABLE_KEY: SUPABASE_PUBLISHABLE_KEY,
    getClient,
    ensureSession,
  };
})(window);
