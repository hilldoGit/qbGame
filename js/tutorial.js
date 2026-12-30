(function (global) {
  'use strict';

  const LESSONS = [
    {
      id: 'passing',
      kicker: 'LESSON 1 OF 6 • PASSING MECHANICS',
      title: 'BULLET PASS vs. LOB PASS',
      svg: `
        <svg viewBox="0 0 320 110" class="tut-svg" aria-hidden="true">
          <rect width="320" height="110" rx="10" fill="#090d12" stroke="rgba(255,255,255,0.14)"/>
          <circle cx="38" cy="82" r="9" fill="#ffffff"/>
          <text x="38" y="85" text-anchor="middle" font-size="8" font-weight="900" fill="#000">QB</text>
          <circle cx="160" cy="64" r="8" fill="#ef4444" opacity="0.85"/>
          <text x="160" y="67" text-anchor="middle" font-size="8" font-weight="900" fill="#fff">X</text>
          <circle cx="272" cy="78" r="9" fill="#22c55e"/>
          <text x="272" y="81" text-anchor="middle" font-size="8" font-weight="900" fill="#000">WR</text>
          <path d="M48 80 Q160 66 262 78" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-dasharray="5 3"/>
          <text x="160" y="96" text-anchor="middle" font-size="9" font-weight="800" fill="#38bdf8">QUICK CLICK = BULLET (FAST &amp; FLAT)</text>
          <path d="M48 76 Q160 6 264 72" fill="none" stroke="#facc15" stroke-width="2.8"/>
          <text x="160" y="22" text-anchor="middle" font-size="9" font-weight="800" fill="#fde047">HOLD &amp; RELEASE = LOB (CLEARS DEFENDERS)</text>
        </svg>`,
      points: [
        '<strong>Bullet Pass (Quick Click / Tap &lt; 160ms):</strong> Fires a fast, flat dart (1.18× speed). Best for tight windows, slants, and beating closing safeties.',
        '<strong>Touch / Lob Pass (Hold &amp; Release):</strong> The longer you hold (up to 650ms), the higher the arc (up to 1.65× apex). Ideal for floating passes <em>over</em> front-side defenders and linebackers.',
        '<strong>Lead Your Receiver:</strong> Aim ahead of the route so the ball lands in the receiver\'s <strong>Green</strong> sweet spot for maximum accuracy and Yards After Catch (YAC).',
      ],
      controls: 'Desktop: Click / Hold-Release on field  •  Mobile: Tap / Hold-Release',
    },
    {
      id: 'rpo',
      kicker: 'LESSON 2 OF 6 • RPO RUNNING GAME',
      title: 'RB HANDOFF & FOLLOW-UP JUKE METERS',
      svg: `
        <svg viewBox="0 0 320 110" class="tut-svg" aria-hidden="true">
          <rect width="320" height="110" rx="10" fill="#090d12" stroke="rgba(255,255,255,0.14)"/>
          <line x1="20" y1="62" x2="300" y2="62" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="4 4"/>
          <circle cx="52" cy="86" r="9" fill="#ffffff"/><text x="52" y="89" text-anchor="middle" font-size="8" font-weight="900" fill="#000">QB</text>
          <circle cx="96" cy="86" r="9" fill="#22c55e" stroke="#fde047" stroke-width="2"/><text x="96" y="89" text-anchor="middle" font-size="8" font-weight="900" fill="#000">RB</text>
          <path d="M62 86 L84 86" stroke="#fde047" stroke-width="2.5"/>
          <rect x="26" y="16" width="54" height="20" rx="4" fill="rgba(34,197,94,0.2)" stroke="#22c55e"/>
          <text x="53" y="29" text-anchor="middle" font-size="8" font-weight="900" fill="#86efac">GAP</text>
          <text x="96" y="29" text-anchor="middle" font-size="11" font-weight="900" fill="#94a3b8">→</text>
          <g transform="translate(114, 15)">
            <rect width="182" height="22" rx="4" fill="rgba(239,68,68,0.28)" stroke="rgba(255,255,255,0.35)"/>
            <rect x="64" y="1" width="54" height="20" fill="rgba(234,179,8,0.45)"/>
            <rect x="80" y="1" width="22" height="20" fill="#22c55e"/>
            <rect x="134" y="1" width="26" height="20" fill="rgba(249,115,22,0.75)" stroke="#fb923c" stroke-width="1"/>
            <line x1="91" y1="-3" x2="91" y2="25" stroke="#ffffff" stroke-width="2.5"/>
            <text x="91" y="36" text-anchor="middle" font-size="8" font-weight="900" fill="#86efac">GREEN = CHAIN JUKE (UP TO 5×!)</text>
            <text x="147" y="48" text-anchor="middle" font-size="7.5" font-weight="800" fill="#fdba74">AVOID FUMBLE ZONE</text>
          </g>
          <text x="205" y="89" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fde047">NAIL 5TH GREEN → BREAKAWAY CHANCE!</text>
        </svg>`,
      points: [
        '<strong>1. Handoff &amp; Pick a Gap:</strong> Within the <strong>1.05s RPO window</strong> after the snap, click/tap the highlighted <strong>RB</strong> (or press <strong>H</strong>), then pick the <strong>Left</strong>, <strong>Middle</strong>, or <strong>Right</strong> lane.',
        '<strong>2. Lock the Initial Burst Meter:</strong> Tap/click anywhere (or press <strong>Space</strong>) when the needle hits <strong>Green</strong> for a strong burst and a wider first juke window.',
        '<strong>3. Chain Follow-Up Juke Meters (Up to 5×):</strong> After 2 yards, shifting-angle <strong>Juke Meters</strong> pop up! Hit <strong>Green</strong> to break tackles and chain the next juke — each gets faster and tighter, and nailing all <strong>5 Greens</strong> unlocks a <strong>breakaway big-run chance</strong>.',
        '<strong>4. Avoid the Fumble Strip:</strong> Watch out for the highlighted <strong>15% Fumble Danger Zone</strong> on follow-up juke bars — stopping inside it triggers a miss and risks a <strong>forced fumble</strong>!',
      ],
      controls: 'Handoff: Click RB / H key / HANDOFF btn  •  Lock Burst & Juke Meters: Tap / Click / Space',
    },
    {
      id: 'scramble',
      kicker: 'LESSON 3 OF 6 • IMPROVISING',
      title: 'RUNNING AS THE QB (SCRAMBLE)',
      svg: `
        <svg viewBox="0 0 320 110" class="tut-svg" aria-hidden="true">
          <rect width="320" height="110" rx="10" fill="#090d12" stroke="rgba(255,255,255,0.14)"/>
          <line x1="20" y1="60" x2="300" y2="60" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="4 4"/>
          <circle cx="160" cy="86" r="10" fill="#ffffff" stroke="#fde047" stroke-width="2.5"/>
          <text x="160" y="89" text-anchor="middle" font-size="8" font-weight="900" fill="#000">QB</text>
          <path d="M160 74 Q165 44 222 24" fill="none" stroke="#22c55e" stroke-width="3" stroke-linecap="round"/>
          <polygon points="228,21 217,20 222,30" fill="#22c55e"/>
          <text x="160" y="18" text-anchor="middle" font-size="9" font-weight="900" fill="#fde047">CLICK / TAP QB AFTER RPO WINDOW TO SCRAMBLE!</text>
        </svg>`,
      points: [
        '<strong>When Receivers Are Covered:</strong> Once the brief 1.05s RB handoff window closes, click or tap directly on your <strong>QB</strong> in the pocket to tuck it and run!',
        '<strong>Same Gap &amp; Follow-Up Juke Meters:</strong> Pick an open running lane, lock the burst meter, and chain up to 5 follow-up juke clicks (avoiding the fumble strip) to pick up crucial 1st downs.',
        '<strong>Risk vs. Reward:</strong> Scrambling into a stacked box or blitz carries higher <strong>fumble risk</strong> on a Red miss. In Season Mode, <em>Scrambler</em> &amp; <em>Unicorn</em> QBs gain extra scramble speed!',
      ],
      controls: 'After RPO window closes: Click / Tap directly on your QB',
    },
    {
      id: 'pump',
      kicker: 'LESSON 4 OF 6 • DEFENDER MANIPULATION',
      title: 'THE PUMP FAKE',
      svg: `
        <svg viewBox="0 0 320 110" class="tut-svg" aria-hidden="true">
          <rect width="320" height="110" rx="10" fill="#090d12" stroke="rgba(255,255,255,0.14)"/>
          <circle cx="52" cy="76" r="9" fill="#ffffff"/><text x="52" y="79" text-anchor="middle" font-size="8" font-weight="900" fill="#000">QB</text>
          <circle cx="165" cy="48" r="14" fill="rgba(56,189,248,0.2)" stroke="#38bdf8" stroke-dasharray="3 2"/>
          <circle cx="165" cy="48" r="8" fill="#ef4444"/><text x="165" y="51" text-anchor="middle" font-size="8" font-weight="900" fill="#fff">X</text>
          <text x="165" y="80" text-anchor="middle" font-size="8.5" font-weight="900" fill="#7dd3fc">FROZEN 0.42s!</text>
          <path d="M195 56 L266 28" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="270" cy="26" r="8" fill="#22c55e"/><text x="270" y="29" text-anchor="middle" font-size="8" font-weight="900" fill="#000">WR</text>
          <text x="242" y="64" text-anchor="middle" font-size="8.5" font-weight="900" fill="#86efac">SEPARATION!</text>
        </svg>`,
      points: [
        '<strong>Freeze Defenders:</strong> Trigger a Pump Fake once per play to freeze defenders in place for <strong>0.42 seconds</strong> while your receivers keep running.',
        '<strong>Create Separation:</strong> Great against tight Yellow/Red coverage or right before a receiver makes a sharp route break.',
        '<strong>Brief Recovery:</strong> Your QB takes a <strong>0.22s</strong> reset before throwing, so don\'t pump fake with a blitzer in your face!',
      ],
      controls: 'Desktop: Right-Click or Q key  •  Mobile: Tap PUMP FAKE button',
    },
    {
      id: 'clock',
      kicker: 'LESSON 5 OF 6 • GAME MANAGEMENT',
      title: 'SPIKE, KNEEL & ONSIDE KICKS',
      svg: `
        <svg viewBox="0 0 320 110" class="tut-svg" aria-hidden="true">
          <rect width="320" height="110" rx="10" fill="#090d12" stroke="rgba(255,255,255,0.14)"/>
          <rect x="18" y="20" width="132" height="70" rx="8" fill="rgba(56,189,248,0.12)" stroke="#38bdf8"/>
          <text x="84" y="46" text-anchor="middle" font-size="11" font-weight="900" fill="#7dd3fc">SPIKE</text>
          <text x="84" y="64" text-anchor="middle" font-size="8.5" fill="#e2e8f0">Stops running clock</text>
          <text x="84" y="77" text-anchor="middle" font-size="8" fill="#94a3b8">Costs 1 down • 0 yds</text>
          <rect x="170" y="20" width="132" height="70" rx="8" fill="rgba(250,204,21,0.12)" stroke="#facc15"/>
          <text x="236" y="46" text-anchor="middle" font-size="11" font-weight="900" fill="#fde047">KNEEL</text>
          <text x="236" y="64" text-anchor="middle" font-size="8.5" fill="#e2e8f0">Burns 38s safely</text>
          <text x="236" y="77" text-anchor="middle" font-size="8" fill="#94a3b8">-1 yd • 0% turnover risk</text>
        </svg>`,
      points: [
        '<strong>SPIKE (Pre-Snap when clock is running):</strong> Immediately stops the clock at the cost of 1 down. Lifesaver on late-game drives when you have no timeouts left!',
        '<strong>KNEEL (Pre-Snap):</strong> Takes a safe 1-yard loss and chews <strong>38 seconds</strong> off the clock with zero interception or fumble risk — use it to ice a late lead.',
        '<strong>ONSIDE KICK (Pre-Kickoff):</strong> Before kicking off, you can declare an <strong>Onside Kick (~5% recovery)</strong> to try to steal possession near midfield!',
      ],
      controls: 'Use SPIKE / KNEEL buttons in the top HUD or bottom mobile bar pre-snap',
    },
    {
      id: 'hurryup',
      kicker: 'LESSON 6 OF 6 • TWO-MINUTE DRILL & CLOCK',
      title: 'HURRY-UP OFFENSE RULES',
      svg: `
        <svg viewBox="0 0 320 110" class="tut-svg" aria-hidden="true">
          <rect width="320" height="110" rx="10" fill="#090d12" stroke="rgba(255,255,255,0.14)"/>
          <rect x="14" y="14" width="24" height="82" fill="rgba(34,197,94,0.22)"/>
          <rect x="282" y="14" width="24" height="82" fill="rgba(34,197,94,0.22)"/>
          <text x="160" y="34" text-anchor="middle" font-size="11" font-weight="900" fill="#fde047">UNDER 2:00 (Q2 • Q4 • OT)</text>
          <text x="160" y="54" text-anchor="middle" font-size="9" fill="#ffffff">In-Bounds Catch → 2.4× Hurry-Up Hustle (Clock Runs!)</text>
          <text x="160" y="72" text-anchor="middle" font-size="9" font-weight="800" fill="#86efac">Green Sideline Strips → CLOCK STOPS!</text>
          <text x="160" y="90" text-anchor="middle" font-size="8.5" fill="#94a3b8">Outside 2:00: In-bounds plays trigger automatic 30s runoff</text>
        </svg>`,
      points: [
        '<strong>Outside 2:00:</strong> In-bounds catches and runs automatically burn a <strong>30-second play-clock runoff</strong> unless you call a Timeout.',
        '<strong>Under 2:00 (Q2, Q4 &amp; OT):</strong> In-bounds plays trigger <strong>Same-Personnel Hurry-Up</strong> — your offense hustles to the new Line of Scrimmage at <strong>2.4× speed</strong> while the game clock ticks down!',
        '<strong>How to Stop the Clock:</strong> Catch or run into the <strong>green sideline strips</strong>, throw an incompletion, call a <strong>Timeout</strong> (3/half), or <strong>Spike</strong> the ball.',
      ],
      controls: 'Watch the green sideline zones & Call Timeout popup on in-bounds plays!',
    },
  ];

  class TutorialController {
    constructor() {
      this.overlayEl = document.getElementById('tutorial-overlay');
      this.rootEl = document.getElementById('tutorial-root');
      this.index = 0;
    }

    open(startIndex = 0) {
      if (!this.overlayEl || !this.rootEl) return;
      this.index = Math.max(0, Math.min(LESSONS.length - 1, startIndex));
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      if (global.QBAnalytics) {
        global.QBAnalytics.track('tutorial_open', {
          lesson: (LESSONS[this.index] && LESSONS[this.index].id) || 'passing',
        });
      }
      this.render();
    }

    close() {
      if (this.overlayEl) this.overlayEl.classList.add('hidden');
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.remove('hidden');
    }

    render() {
      const lesson = LESSONS[this.index];
      const dotsHtml = LESSONS.map(
        (l, i) =>
          `<button type="button" class="tut-dot ${i === this.index ? 'active' : ''}" data-tut-idx="${i}">${i + 1}</button>`
      ).join('');

      const pointsHtml = lesson.points.map((p) => `<li>${p}</li>`).join('');
      const isFirst = this.index === 0;
      const isLast = this.index === LESSONS.length - 1;

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">${lesson.kicker}</div>
            <h2 class="season-heading">${lesson.title}</h2>
          </div>
          <button type="button" class="hud-btn" data-action="close-tut">MENU</button>
        </div>

        <div class="tut-dots">${dotsHtml}</div>

        <div class="tut-body">
          <div class="tut-visual">${lesson.svg}</div>
          <ul class="tut-points">${pointsHtml}</ul>
          <div class="tut-controls-bar">${lesson.controls}</div>
        </div>

        <div class="season-footer-bar">
          <button type="button" class="season-btn" data-action="prev-tut" ${isFirst ? 'disabled' : ''}>← PREV</button>
          <div class="season-top-actions">
            ${
              isLast
                ? `<button type="button" class="season-btn" data-action="try-practice">TRY IN PRACTICE LAB</button>
                   <button type="button" class="season-btn primary" data-action="close-tut">DONE ✓</button>`
                : `<button type="button" class="season-btn primary" data-action="next-tut">NEXT LESSON →</button>`
            }
          </div>
        </div>
      `;

      this.rootEl.querySelectorAll('[data-tut-idx]').forEach((b) =>
        b.addEventListener('click', () => {
          this.index = Number(b.dataset.tutIdx);
          this.render();
        })
      );
      this.rootEl.querySelectorAll('[data-action="close-tut"]').forEach((b) =>
        b.addEventListener('click', () => this.close())
      );
      const prevBtn = this.rootEl.querySelector('[data-action="prev-tut"]');
      if (prevBtn) {
        prevBtn.addEventListener('click', () => {
          if (this.index > 0) {
            this.index -= 1;
            this.render();
          }
        });
      }
      const nextBtn = this.rootEl.querySelector('[data-action="next-tut"]');
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          if (this.index < LESSONS.length - 1) {
            this.index += 1;
            this.render();
          }
        });
      }
      const pracBtn = this.rootEl.querySelector('[data-action="try-practice"]');
      if (pracBtn) {
        pracBtn.addEventListener('click', () => {
          if (this.overlayEl) this.overlayEl.classList.add('hidden');
          if (global.qbGame) {
            global.qbGame.selectedMode = 'practice';
            global.qbGame._startSession();
          }
        });
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const tut = new TutorialController();
    global.QBTutorial = tut;
    const openBtn = document.getElementById('open-tutorial-btn');
    if (openBtn) {
      openBtn.addEventListener('click', () => tut.open(0));
    }
  });
})(window);
