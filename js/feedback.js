(function (global) {
  'use strict';

  const CHANGELOG = [
    {
      version: 'v4.54',
      date: '2026-12-30',
      items: [
        'Fixed the "New version available" PWA banner appearing on fresh loads that are already running the latest version.',
      ],
    },
    {
      version: 'v4.53',
      date: '2026-12-30',
      items: [
        'Added privacy-friendly Umami Cloud usage analytics wrapper with core gameplay event tracking.',
      ],
    },
    {
      version: 'v4.52',
      date: '2026-12-30',
      items: [
        'Added automatic foreground update checks and a Refresh prompt for installed mobile/desktop PWAs without affecting offline play.',
      ],
    },
    {
      version: 'v4.51',
      date: '2026-12-30',
      items: [
        'Added a dedicated favicon (favicon.ico, SVG, and multi-size PNG/touch icons) for crisp browser tab and Chrome shortcut icons.',
      ],
    },
    {
      version: 'v4.50',
      date: '2026-12-29',
      items: [
        'Added Home menu turn and game-ready indicators for online 1v1 matches and online league weekly/playoff games.',
        'Fixed ambient crowd audio continuing to play in the background when switching browser tabs on mobile.',
      ],
    },
    {
      version: 'v4.49',
      date: '2026-12-29',
      items: [
        'Added a clickable info button on incomplete passes to view why a pass couldn\'t be caught.',
      ],
    },
    {
      version: 'v4.48',
      date: '2026-12-29',
      items: [
        'Added Feedback & Change Log to the Main Menu so you can report bugs, request features, and browse updates.',
        'Improved stadium organ audio and fixed settings button styling.',
        'Updated the How to Play tutorial for the new follow-up metered running system.',
      ],
    },
    {
      version: 'v4.47',
      date: '2026-12-29',
      items: [
        'Made Home and Back buttons consistent across Season Mode and Online screens.',
      ],
    },
    {
      version: 'v4.46',
      date: '2026-12-28',
      items: [
        'Balanced Hard difficulty CPU scoring and cleaned up menu audio transitions.',
      ],
    },
    {
      version: 'v4.45',
      date: '2026-12-28',
      items: [
        'Added Online League playoff seeding, a live Playoff Picture tab, and 12-team online playoffs.',
      ],
    },
    {
      version: 'v4.44',
      date: '2026-12-27',
      items: [
        'Added clickable game box scores in the Online League schedule and smoothed out online punt handoffs.',
      ],
    },
    {
      version: 'v4.43',
      date: '2026-12-27',
      items: [
        'Added commissioner team handicaps and fuller head-to-head box scores in Online Leagues.',
        'Fixed an end-of-quarter possession issue on 4th down.',
      ],
    },
    {
      version: 'v4.42',
      date: '2026-12-27',
      items: [
        'Polished end-of-game clock, kneel, and timeout behavior.',
      ],
    },
    {
      version: 'v4.41',
      date: '2026-12-27',
      items: [
        'Added dynamic stadium crowd atmosphere, organ fanfares, referee whistle, and a crowd audio toggle.',
      ],
    },
    {
      version: 'v4.38 – v4.40',
      date: '2026-12-27',
      items: [
        'Added live head-to-head score updates and Look-In spectator support in Online Leagues.',
        'Expanded stadium announcer and quarterback audio clips.',
      ],
    },
    {
      version: 'v4.30 – v4.37',
      date: '2026-12-26',
      items: [
        'Redesigned the Main Menu with a Continue Strip, unified Online Hub, and saved Settings.',
        'Added stadium announcer calls, improved mobile controls, and mid-game online season saves.',
      ],
    },
  ];

  const EMAIL_REGEX = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
  const UNSAFE_HTML_REGEX = /(<\s*\/?\s*(script|iframe|object|embed|svg|style|img|link|meta|form|base)\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|\bon[a-z]+\s*=)/i;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripControlChars(str) {
    return String(str ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  }

  class FeedbackController {
    constructor() {
      this.overlayEl = document.getElementById('feedback-overlay');
      this.rootEl = document.getElementById('feedback-root');
      this.activeTab = 'bug'; // 'bug' | 'feature' | 'changelog'
      this.submitting = false;
      this.banner = null; // { tone: 'success' | 'error', text: string }
      this.drafts = {
        bug: { title: '', description: '', name: '', email: '' },
        feature: { title: '', description: '', name: '', email: '' },
      };
    }

    open(startTab = 'bug') {
      if (!this.overlayEl || !this.rootEl) return;
      this.activeTab = ['bug', 'feature', 'changelog'].includes(startTab) ? startTab : 'bug';
      this.banner = null;
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      this.render();
    }

    close() {
      if (this.overlayEl) this.overlayEl.classList.add('hidden');
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.remove('hidden');
    }

    _getAppVersion() {
      const cfg = global.QBConfig;
      return cfg && cfg.GAME && cfg.GAME.VERSION ? `v${cfg.GAME.VERSION}` : 'v4.50';
    }

    _captureFormDraft() {
      if (this.activeTab !== 'bug' && this.activeTab !== 'feature') return;
      const d = this.drafts[this.activeTab];
      const titleEl = this.rootEl.querySelector('#fb-title');
      const descEl = this.rootEl.querySelector('#fb-desc');
      const nameEl = this.rootEl.querySelector('#fb-name');
      const emailEl = this.rootEl.querySelector('#fb-email');
      if (titleEl) d.title = titleEl.value;
      if (descEl) d.description = descEl.value;
      if (nameEl) d.name = nameEl.value;
      if (emailEl) d.email = emailEl.value;
    }

    async _handleSubmit(e) {
      e.preventDefault();
      if (this.submitting) return;
      this._captureFormDraft();

      const kind = this.activeTab === 'feature' ? 'feature' : 'bug';
      const d = this.drafts[kind];
      const title = stripControlChars(d.title).trim();
      const description = stripControlChars(d.description).trim();
      const name = stripControlChars(d.name).trim();
      const email = stripControlChars(d.email).trim();

      if (title.length < 3 || title.length > 120) {
        this.banner = { tone: 'error', text: 'Title must be between 3 and 120 characters.' };
        this.render();
        return;
      }
      if (description.length < 10 || description.length > 2000) {
        this.banner = { tone: 'error', text: 'Description must be between 10 and 2,000 characters.' };
        this.render();
        return;
      }
      if (name.length > 80) {
        this.banner = { tone: 'error', text: 'Name must be 80 characters or fewer.' };
        this.render();
        return;
      }
      if (email && (email.length > 120 || !EMAIL_REGEX.test(email))) {
        this.banner = { tone: 'error', text: 'Please enter a valid email address (or leave it blank).' };
        this.render();
        return;
      }
      if (UNSAFE_HTML_REGEX.test(title) || UNSAFE_HTML_REGEX.test(description) || UNSAFE_HTML_REGEX.test(name)) {
        this.banner = { tone: 'error', text: 'HTML tags and script content are not allowed.' };
        this.render();
        return;
      }

      if (!global.QBSupabase || typeof global.QBSupabase.submitFeedback !== 'function') {
        this.banner = { tone: 'error', text: 'Feedback service is currently unavailable.' };
        this.render();
        return;
      }

      this.submitting = true;
      this.banner = null;
      this.render();

      try {
        await global.QBSupabase.submitFeedback({
          kind,
          title,
          description,
          contactName: name,
          contactEmail: email,
          appVersion: this._getAppVersion(),
        });
        if (global.QBAnalytics) {
          global.QBAnalytics.track('feedback_submit', { kind });
        }
        this.drafts[kind] = { title: '', description: '', name: d.name, email: d.email };
        this.banner = {
          tone: 'success',
          text:
            kind === 'bug'
              ? 'Bug report submitted! Thank you for helping improve QB Passing Game.'
              : 'Feature request submitted! Thanks for sharing your idea.',
        };
      } catch (err) {
        this.banner = {
          tone: 'error',
          text: err && err.message ? err.message : 'Unable to submit right now. Please try again.',
        };
      } finally {
        this.submitting = false;
        this.render();
      }
    }

    _renderForm(kind) {
      const isBug = kind === 'bug';
      const d = this.drafts[kind];
      const ver = this._getAppVersion();
      const bannerHtml = this.banner
        ? `<div class="online-alert ${this.banner.tone === 'success' ? 'info' : 'error'}" role="status">${escapeHtml(this.banner.text)}</div>`
        : '';

      return `
        ${bannerHtml}
        <form id="feedback-form" class="feedback-form" novalidate>
          <label class="online-field">
            <span>${isBug ? 'BUG SUMMARY *' : 'FEATURE TITLE *'}</span>
            <input
              id="fb-title"
              class="online-input"
              type="text"
              maxlength="120"
              required
              autocomplete="off"
              placeholder="${isBug ? 'e.g. Punt clock stayed running after touchback' : 'e.g. Custom team jersey color editor'}"
              value="${escapeHtml(d.title)}"
            />
          </label>

          <label class="online-field">
            <span class="feedback-label-row">
              <span>${isBug ? 'WHAT HAPPENED? *' : 'DESCRIBE YOUR IDEA *'}</span>
              <span id="fb-desc-count" class="feedback-char-count">${d.description.length} / 2000</span>
            </span>
            <textarea
              id="fb-desc"
              class="online-input feedback-textarea"
              rows="5"
              maxlength="2000"
              required
              placeholder="${
                isBug
                  ? 'What mode were you playing (Quick Play, Season, Online), what happened, and how can we reproduce it?'
                  : 'Tell us how this feature would work and why it would make the game more fun!'
              }"
            >${escapeHtml(d.description)}</textarea>
          </label>

          <div class="online-form-grid">
            <label class="online-field">
              <span>NAME (OPTIONAL)</span>
              <input
                id="fb-name"
                class="online-input"
                type="text"
                maxlength="80"
                autocomplete="name"
                placeholder="Optional"
                value="${escapeHtml(d.name)}"
              />
            </label>

            <label class="online-field">
              <span>EMAIL (OPTIONAL)</span>
              <input
                id="fb-email"
                class="online-input"
                type="email"
                maxlength="120"
                autocomplete="email"
                placeholder="Optional — if you'd like a follow-up"
                value="${escapeHtml(d.email)}"
              />
            </label>
          </div>

          <div class="feedback-form-footer">
            <span class="feedback-meta-note">App version ${escapeHtml(ver)} is attached automatically. Plain text only.</span>
            <button type="submit" class="season-btn primary" ${this.submitting ? 'disabled' : ''}>
              ${this.submitting ? 'SUBMITTING...' : isBug ? 'SUBMIT BUG REPORT' : 'SUBMIT FEATURE REQUEST'}
            </button>
          </div>
        </form>
      `;
    }

    _renderChangelog() {
      const entriesHtml = CHANGELOG.map(
        (rel) => `
          <div class="changelog-entry">
            <div class="changelog-entry-head">
              <span class="changelog-ver">${escapeHtml(rel.version)}</span>
              <span class="changelog-date">${escapeHtml(rel.date)}</span>
            </div>
            <ul class="changelog-items">
              ${rel.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
            </ul>
          </div>
        `
      ).join('');

      return `<div class="changelog-list">${entriesHtml}</div>`;
    }

    render() {
      const tab = this.activeTab;
      const bodyHtml = tab === 'changelog' ? this._renderChangelog() : this._renderForm(tab);

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">COMMUNITY &amp; UPDATES</div>
            <h2 class="season-heading">FEEDBACK &amp; CHANGE LOG</h2>
          </div>
          <button type="button" class="hud-btn menu-back-btn" data-fb-action="close">← HOME</button>
        </div>

        <div class="season-tabs feedback-tabs" role="tablist" aria-label="Feedback and Change Log">
          <button type="button" class="season-tab ${tab === 'bug' ? 'active' : ''}" data-fb-tab="bug" role="tab" aria-selected="${tab === 'bug'}">🐞 REPORT A BUG</button>
          <button type="button" class="season-tab ${tab === 'feature' ? 'active' : ''}" data-fb-tab="feature" role="tab" aria-selected="${tab === 'feature'}">💡 REQUEST A FEATURE</button>
          <button type="button" class="season-tab ${tab === 'changelog' ? 'active' : ''}" data-fb-tab="changelog" role="tab" aria-selected="${tab === 'changelog'}">📜 CHANGE LOG</button>
        </div>

        <div class="feedback-body">${bodyHtml}</div>
      `;

      const closeBtn = this.rootEl.querySelector('[data-fb-action="close"]');
      if (closeBtn) closeBtn.addEventListener('click', () => this.close());

      this.rootEl.querySelectorAll('[data-fb-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._captureFormDraft();
          this.activeTab = btn.dataset.fbTab;
          this.banner = null;
          this.render();
        });
      });

      const form = this.rootEl.querySelector('#feedback-form');
      if (form) {
        form.addEventListener('submit', (e) => this._handleSubmit(e));
      }

      const descEl = this.rootEl.querySelector('#fb-desc');
      const countEl = this.rootEl.querySelector('#fb-desc-count');
      if (descEl && countEl) {
        descEl.addEventListener('input', () => {
          countEl.textContent = `${descEl.value.length} / 2000`;
        });
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const fb = new FeedbackController();
    global.QBFeedback = fb;
    const openBtn = document.getElementById('open-feedback-btn');
    if (openBtn) {
      openBtn.addEventListener('click', () => fb.open('bug'));
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && fb.overlayEl && !fb.overlayEl.classList.contains('hidden')) {
        fb.close();
      }
    });
  });
})(window);
