(function (global) {
  'use strict';

  // ===========================================================================
  // Umami Cloud configuration
  // 1. Create a free account at https://cloud.umami.is
  // 2. Add a Website (e.g., hilldogit.github.io) and copy its Website ID below.
  //    While blank, analytics stays safely disabled with zero network requests.
  // ===========================================================================
  const UMAMI_WEBSITE_ID = '0e02da46-89c5-4bd5-9bd0-0c285885ac7a';
  const UMAMI_SCRIPT_URL = 'https://cloud.umami.is/script.js';

  const MAX_QUEUE_SIZE = 25;
  const eventQueue = [];
  let scriptInjected = false;
  let appOpenTracked = false;

  function isLocalHost() {
    try {
      const proto = global.location && global.location.protocol;
      const host = (global.location && global.location.hostname) || '';
      return (
        proto === 'file:' ||
        !host ||
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host.endsWith('.local')
      );
    } catch (_e) {
      return true;
    }
  }

  function isDebugEnabled() {
    try {
      if (global.location && /[?&]analytics_debug=1(?:&|$)/.test(global.location.search)) {
        return true;
      }
      return global.localStorage && global.localStorage.getItem('qbGame.analyticsDebug') === '1';
    } catch (_e) {
      return false;
    }
  }

  function isEnabled() {
    return Boolean(UMAMI_WEBSITE_ID && UMAMI_WEBSITE_ID.trim()) && !isLocalHost();
  }

  function getAppVersion() {
    try {
      return (global.QBConfig && global.QBConfig.GAME && global.QBConfig.GAME.VERSION) || 'unknown';
    } catch (_e) {
      return 'unknown';
    }
  }

  function sanitizeProps(props) {
    const out = { version: getAppVersion() };
    if (!props || typeof props !== 'object') return out;
    const keys = Object.keys(props);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      const v = props[k];
      if (v === undefined || v === null) continue;
      if (typeof v === 'boolean' || typeof v === 'number') {
        if (typeof v === 'number' && !Number.isFinite(v)) continue;
        out[k] = v;
      } else if (typeof v === 'string') {
        out[k] = v.slice(0, 100);
      } else {
        out[k] = String(v).slice(0, 100);
      }
    }
    return out;
  }

  function sendNow(name, payload) {
    try {
      if (global.umami && typeof global.umami.track === 'function') {
        global.umami.track(name, payload);
        return true;
      }
    } catch (_e) {
      // Fail silently if blocked or unavailable
    }
    return false;
  }

  function flush() {
    if (!isEnabled()) {
      eventQueue.length = 0;
      return;
    }
    if (!global.umami || typeof global.umami.track !== 'function') return;
    while (eventQueue.length > 0) {
      const item = eventQueue.shift();
      sendNow(item.name, item.payload);
    }
  }

  function injectUmamiScript() {
    if (scriptInjected || !isEnabled()) return;
    if (typeof document === 'undefined' || !document.head) return;
    if (global.navigator && global.navigator.onLine === false) return;

    scriptInjected = true;
    try {
      const script = document.createElement('script');
      script.defer = true;
      script.src = UMAMI_SCRIPT_URL;
      script.setAttribute('data-website-id', UMAMI_WEBSITE_ID.trim());
      script.onload = () => {
        flush();
      };
      script.onerror = () => {
        // Ad-blocker or offline — drop queued events quietly
        eventQueue.length = 0;
      };
      document.head.appendChild(script);
    } catch (_e) {
      // Ignore DOM/security errors
    }
  }

  function track(eventName, props) {
    if (!eventName || typeof eventName !== 'string') return;
    const cleanName = eventName.trim().slice(0, 50);
    if (!cleanName) return;

    const payload = sanitizeProps(props);

    if (isDebugEnabled()) {
      try {
        console.debug('[QBAnalytics]', cleanName, payload);
      } catch (_e) {
        // Ignore console errors
      }
    }

    if (!isEnabled()) return;

    if (!sendNow(cleanName, payload)) {
      if (eventQueue.length >= MAX_QUEUE_SIZE) {
        eventQueue.shift();
      }
      eventQueue.push({ name: cleanName, payload });
      injectUmamiScript();
    }
  }

  function trackAppOpen() {
    if (appOpenTracked) return;
    appOpenTracked = true;

    let standalone = false;
    try {
      standalone = Boolean(
        (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) ||
          (global.navigator && global.navigator.standalone === true)
      );
    } catch (_e) {
      standalone = false;
    }

    let touch = false;
    try {
      touch = Boolean(
        'ontouchstart' in global || (global.navigator && global.navigator.maxTouchPoints > 0)
      );
    } catch (_e) {
      touch = false;
    }

    const w = global.innerWidth || 0;
    const viewport = w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';

    track('app_open', { standalone, touch, viewport });
  }

  function init() {
    injectUmamiScript();
    trackAppOpen();
  }

  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  global.QBAnalytics = {
    track,
    isEnabled,
    flush,
  };
})(window);
