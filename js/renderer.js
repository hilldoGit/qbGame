(function (global) {
  'use strict';

  const { FIELD, GAME, BALL, CATCH, DEFENSE } = global.QBConfig;

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  class FieldRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');

      this.sideMargin = FIELD.SIDE_MARGIN;
      this.totalWorldWidth = FIELD.WIDTH + this.sideMargin * 2;
      this.totalWorldHeight = FIELD.VIEW_MAX_Y - FIELD.VIEW_MIN_Y;

      this.scale = 1; // pixels per yard (CSS pixels)
      this.dpr = 1;
      this.cssWidth = 0;
      this.cssHeight = 0;

      this.resize();
    }

    resize() {
      const parent = this.canvas.parentElement;
      const availW = parent ? parent.clientWidth : window.innerWidth;
      const availH = parent ? parent.clientHeight : window.innerHeight - 56;

      const isMobile = availW < 640;
      this.sideMargin = isMobile ? FIELD.MOBILE_SIDE_MARGIN : FIELD.SIDE_MARGIN;
      this.totalWorldWidth = FIELD.WIDTH + this.sideMargin * 2;
      this.totalWorldHeight = FIELD.VIEW_MAX_Y - FIELD.VIEW_MIN_Y;

      const pad = isMobile ? 0 : 16;
      const maxW = Math.max(160, availW - pad * 2);
      const maxH = Math.max(160, availH - pad * 2);

      const scaleX = maxW / this.totalWorldWidth;
      const scaleY = maxH / this.totalWorldHeight;
      this.scale = Math.min(scaleX, scaleY);

      this.cssWidth = Math.floor(this.totalWorldWidth * this.scale);
      this.cssHeight = Math.floor(this.totalWorldHeight * this.scale);
      this.dpr = window.devicePixelRatio || 1;

      this.canvas.style.width = `${this.cssWidth}px`;
      this.canvas.style.height = `${this.cssHeight}px`;
      this.canvas.width = Math.round(this.cssWidth * this.dpr);
      this.canvas.height = Math.round(this.cssHeight * this.dpr);
    }

    worldToCanvas(wx, wy) {
      const cx = (wx + this.sideMargin) * this.scale;
      const cy = (FIELD.VIEW_MAX_Y - wy) * this.scale;
      return { x: cx, y: cy };
    }

    canvasToWorld(cx, cy) {
      const wx = cx / this.scale - this.sideMargin;
      const wy = FIELD.VIEW_MAX_Y - cy / this.scale;
      return { x: wx, y: wy };
    }

    render(state) {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

      // Compute camera transform and screen shake
      const cam = state.camera || {
        x: FIELD.WIDTH / 2,
        y: (FIELD.VIEW_MIN_Y + FIELD.VIEW_MAX_Y) / 2,
        zoom: 1.0,
      };
      const camCanvasPos = this.worldToCanvas(cam.x, cam.y);
      let shakeX = 0;
      let shakeY = 0;
      if (state.fx && state.fx.shakeTimer > 0 && state.fx.shakeDuration > 0) {
        const ratio = state.fx.shakeTimer / state.fx.shakeDuration;
        const mag = state.fx.shakeIntensity * ratio;
        shakeX = (Math.random() - 0.5) * 2 * mag;
        shakeY = (Math.random() - 0.5) * 2 * mag;
      }

      // --- WORLD-SPACE PASS (tracks & zooms with camera) ---
      ctx.save();
      ctx.translate(this.cssWidth / 2 + shakeX, this.cssHeight / 2 + shakeY);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-camCanvasPos.x, -camCanvasPos.y);

      this._drawField(ctx, state);

      if (state.phase === 'MENU') {
        ctx.restore();
        ctx.restore();
        return;
      }

      if (state.wind && state.wind.mph > 0) {
        this._drawWindStreaks(ctx, state.wind, state.windTime || 0);
      }

      if (state.phase === 'HURRY_UP' && state.hurryUp) {
        this._drawHurryUpMarkers(ctx, state.hurryUp);
      } else {
        let routeAlpha = 1.0;
        if (state.routeLinesMode === 'fade' && state.phase !== 'PRE_SNAP') {
          const elapsed = state.postSnapElapsed || 0;
          if (elapsed > GAME.ROUTE_FADE_DELAY_SEC) {
            routeAlpha = Math.max(
              0,
              1 - (elapsed - GAME.ROUTE_FADE_DELAY_SEC) / GAME.ROUTE_FADE_DURATION_SEC
            );
          }
        }
        if (routeAlpha > 0.01) {
          this._drawRoutes(ctx, state.receivers, routeAlpha);
        }
      }

      if (state.phase === 'PLAYING') {
        if (state.throwCharge) {
          this._drawThrowCharge(ctx, state.throwCharge);
        } else if (state.hoverPoint) {
          this._drawAimPreview(ctx, state.hoverPoint);
        }
      }

      if (state.targetPoint && state.phase === 'BALL_IN_FLIGHT') {
        this._drawTargetReticle(ctx, state.targetPoint);
      }

      // Fade in receiver & defender effective catch/contest ranges as camera tightens up
      const rangeAlpha = Math.max(0, Math.min(1, (cam.zoom - 1.06) / 0.34));
      if (
        rangeAlpha > 0.01 &&
        (state.phase === 'BALL_IN_FLIGHT' || state.phase === 'TURN_RESULT')
      ) {
        this._drawCatchRanges(ctx, state, rangeAlpha);
      }

      if (state.phase === 'TURN_RESULT' && state.ball && state.ball.trail) {
        this._drawReplayGhost(ctx, state.ball, state.lastResult);
      }

      if (state.laserRobot) {
        this._drawLaserRobot(ctx, state.laserRobot);
      }

      if (state.phase === 'YAC_RUN' && state.yac) {
        this._drawYacTrail(ctx, state.yac);
      }

      if (state.phase === 'RPO_RUN' && state.run) {
        this._drawRunUnderlay(ctx, state.run, state.hoverPoint);
      }

      this._drawDefenders(ctx, state);
      this._drawPlayers(ctx, state);

      if (state.phase === 'RPO_RUN' && state.run) {
        this._drawRunOverlay(ctx, state.run);
      }

      if (state.phase === 'YAC_RUN' && state.yac) {
        this._drawYacCarrierOverlay(ctx, state.yac);
      }

      if (state.pumpFakeFx && state.phase === 'PLAYING') {
        this._drawPumpFakeFx(ctx, state.qb, state.pumpFakeFx);
      }

      if (state.ball && state.phase === 'BALL_IN_FLIGHT') {
        this._drawBall(ctx, state.ball);
      }

      if (state.laserFx) {
        this._drawLaserFx(ctx, state.laserFx);
      }

      if (state.phase === 'PRE_SNAP') {
        this._drawPreSnapPrompt(ctx, state);
      }

      ctx.restore(); // End world-space camera transform

      // --- SCREEN-SPACE UI PASS (crisp & unzoomed) ---
      if (
        state.phase === 'PRE_SNAP' &&
        (state.mode === 'drill' || state.mode === 'full') &&
        state.downDistanceText
      ) {
        this._drawPreSnapDownDistance(ctx, state);
      } else if (state.phase === 'PLAYING') {
        this._drawCountdown(ctx, state.sackTimer, state.isBlitz);
        if (state.isBlitz) {
          this._drawBlitzBanner(ctx, state.postSnapElapsed, state.blitzType);
        }
      } else if (state.phase === 'RPO_RUN' && state.run) {
        this._drawRunBanner(ctx, state.run);
      } else if (state.phase === 'HURRY_UP') {
        this._drawHurryUpBanner(ctx);
      } else if (state.phase === 'TURN_RESULT' && state.lastResult) {
        this._drawResultBanner(ctx, state);
      }

      if (state.wind && state.wind.mph > 0) {
        this._drawWindBadge(ctx, state.wind);
      }

      // Subtle edge flash on BLITZ!! / INTERCEPTED! / SACKED!
      if (state.fx && state.fx.flashTimer > 0 && state.fx.flashDuration > 0) {
        const ratio = state.fx.flashTimer / state.fx.flashDuration;
        ctx.save();
        ctx.globalAlpha = ratio;
        ctx.strokeStyle = state.fx.flashColor;
        ctx.lineWidth = 18;
        ctx.strokeRect(0, 0, this.cssWidth, this.cssHeight);
        ctx.restore();
      }

      ctx.restore();
    }

    _getPlayableTopY(state) {
      if (state && (state.mode === 'drill' || state.mode === 'full')) {
        const goalLineY = GAME.DRILL_GOAL_LINE_YARD - (state.yardLine || GAME.DRILL_START_YARD);
        return Math.min(FIELD.PLAYABLE_DEPTH, goalLineY + GAME.DRILL_END_ZONE_DEPTH);
      }
      return FIELD.PLAYABLE_DEPTH;
    }

    _drawField(ctx, state) {
      const isDrill = state && (state.mode === 'drill' || state.mode === 'full');
      const yardLine = isDrill ? (state.yardLine || GAME.DRILL_START_YARD) : 0;
      const goalLineY = isDrill ? GAME.DRILL_GOAL_LINE_YARD - yardLine : Infinity;
      const endZoneBackY = isDrill ? goalLineY + GAME.DRILL_END_ZONE_DEPTH : Infinity;
      const isLongRun = Boolean(
        isDrill &&
          state.run &&
          state.run.outcome &&
          state.run.outcome.isHugeBreakaway &&
          (state.phase === 'RPO_RUN' || state.phase === 'TURN_RESULT')
      );
      const effectiveViewMaxY = isLongRun
        ? Math.max(FIELD.VIEW_MAX_Y, endZoneBackY + 3.0)
        : FIELD.VIEW_MAX_Y;
      const playableTopY = isLongRun
        ? Math.max(this._getPlayableTopY(state), endZoneBackY)
        : this._getPlayableTopY(state);

      const leftSide = this.worldToCanvas(0, effectiveViewMaxY).x;
      const rightSide = this.worldToCanvas(FIELD.WIDTH, effectiveViewMaxY).x;
      const fieldPxW = rightSide - leftSide;

      const topBoundY = this.worldToCanvas(0, playableTopY).y;
      const losYPos = this.worldToCanvas(0, 0).y;
      const viewTopY = this.worldToCanvas(0, effectiveViewMaxY).y;
      const viewBotY = this.worldToCanvas(0, FIELD.VIEW_MIN_Y).y;

      // Subtle out-of-bounds top zone above playable top boundary
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.fillRect(leftSide, viewTopY, fieldPxW, topBoundY - viewTopY);

      // In 2-Minute Drill / Full Game, draw the End Zone when visible
      if (isDrill && goalLineY <= effectiveViewMaxY) {
        const ezBottomY = this.worldToCanvas(0, goalLineY).y;
        const ezTopY = this.worldToCanvas(0, Math.min(endZoneBackY, effectiveViewMaxY)).y;
        const ezHeight = ezBottomY - ezTopY;

        if (ezHeight > 0) {
          const st = state.seasonTheme || null;
          if (st && st.primary) {
            ctx.save();
            ctx.fillStyle = st.primary;
            ctx.globalAlpha = 0.16;
            ctx.fillRect(leftSide, ezTopY, fieldPxW, ezHeight);
            ctx.restore();
          } else {
            ctx.fillStyle = 'rgba(34, 197, 94, 0.09)';
            ctx.fillRect(leftSide, ezTopY, fieldPxW, ezHeight);
          }

          // Subtle END ZONE watermark (or Season Home Team / Superb Owl watermark)
          if (ezHeight >= 24) {
            const ezFontSize = Math.max(12, Math.min(28, Math.round(ezHeight * 0.40)));
            ctx.save();
            ctx.font = `900 ${ezFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
            ctx.fillStyle = st && st.accent ? st.accent : 'rgba(34, 197, 94, 0.24)';
            if (st) ctx.globalAlpha = 0.32;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const ezLabel = st ? st.endZoneLabel : 'END ZONE';
            ctx.fillText(ezLabel, (leftSide + rightSide) / 2, ezTopY + ezHeight / 2);
            ctx.restore();
          }
        }
      }

      // Season Mode subtle midfield 50-yard emblem
      if (isDrill && state.seasonTheme) {
        const midLocalY = 50 - yardLine;
        if (midLocalY >= FIELD.VIEW_MIN_Y + 2 && midLocalY <= playableTopY - 2) {
          const midPt = this.worldToCanvas(FIELD.WIDTH / 2, midLocalY);
          const r = Math.max(16, this.scale * 3.8);
          const st = state.seasonTheme;
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = st.secondary || '#111827';
          ctx.beginPath();
          ctx.arc(midPt.x, midPt.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = st.primary || '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.globalAlpha = 0.34;
          ctx.fillStyle = st.accent || '#ffffff';
          ctx.font = `900 ${Math.round(r * 0.62)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(st.midfieldAbbr || 'MWL', midPt.x, midPt.y + 1);
          ctx.restore();
        }
      }

      // In 2-Minute Drill, subtly tint the sideline clock-stop strips (up to goal line / playable top)
      if (isDrill) {
        const stopW = GAME.SIDELINE_CLOCK_STOP_YDS * this.scale;
        const stripTopWorldY = Math.min(playableTopY, goalLineY);
        const stripTopY = this.worldToCanvas(0, stripTopWorldY).y;
        if (losYPos > stripTopY) {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.045)';
          ctx.fillRect(leftSide, stripTopY, stopW, losYPos - stripTopY);
          ctx.fillRect(rightSide - stopW, stripTopY, stopW, losYPos - stripTopY);
        }
      }

      // Hash marks
      const hashLeftX = this.worldToCanvas(FIELD.HASH_LEFT, 0).x;
      const hashRightX = this.worldToCanvas(FIELD.HASH_RIGHT, 0).x;
      const hashLen = Math.max(4, this.scale * 0.55);
      const sideTickLen = Math.max(3, this.scale * 0.4);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (isDrill) {
        const minAbs = Math.max(1, Math.ceil(yardLine + FIELD.VIEW_MIN_Y + 1));
        const maxAbs = Math.min(GAME.DRILL_GOAL_LINE_YARD - 1, Math.floor(yardLine + playableTopY));
        for (let absYd = minAbs; absYd <= maxAbs; absYd += 1) {
          if (absYd % 5 === 0) continue;
          const py = this.worldToCanvas(0, absYd - yardLine).y;
          ctx.moveTo(hashLeftX - hashLen * 0.5, py);
          ctx.lineTo(hashLeftX + hashLen * 0.5, py);
          ctx.moveTo(hashRightX - hashLen * 0.5, py);
          ctx.lineTo(hashRightX + hashLen * 0.5, py);
          ctx.moveTo(leftSide, py);
          ctx.lineTo(leftSide + sideTickLen, py);
          ctx.moveTo(rightSide - sideTickLen, py);
          ctx.lineTo(rightSide, py);
        }
      } else {
        for (let yd = -5; yd <= FIELD.PLAYABLE_DEPTH; yd += 1) {
          if (yd % 5 === 0) continue;
          const py = this.worldToCanvas(0, yd).y;
          ctx.moveTo(hashLeftX - hashLen * 0.5, py);
          ctx.lineTo(hashLeftX + hashLen * 0.5, py);
          ctx.moveTo(hashRightX - hashLen * 0.5, py);
          ctx.lineTo(hashRightX + hashLen * 0.5, py);
          ctx.moveTo(leftSide, py);
          ctx.lineTo(leftSide + sideTickLen, py);
          ctx.moveTo(rightSide - sideTickLen, py);
          ctx.lineTo(rightSide, py);
        }
      }
      ctx.stroke();

      // Yard lines every 5 yards
      if (isDrill) {
        const minAbs5 = Math.max(0, Math.ceil((yardLine + FIELD.VIEW_MIN_Y) / 5) * 5);
        const maxAbs5 = Math.min(GAME.DRILL_GOAL_LINE_YARD, Math.floor((yardLine + playableTopY) / 5) * 5);
        for (let absYd = minAbs5; absYd <= maxAbs5; absYd += 5) {
          const localY = absYd - yardLine;
          const py = this.worldToCanvas(0, localY).y;
          ctx.beginPath();
          ctx.moveTo(leftSide, py);
          ctx.lineTo(rightSide, py);

          if (absYd === GAME.DRILL_GOAL_LINE_YARD) {
            ctx.strokeStyle = 'rgba(34, 197, 94, 0.92)';
            ctx.lineWidth = 2.6;
          } else if (absYd === 50) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
            ctx.lineWidth = 1.8;
          } else if (absYd % 10 === 0) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
            ctx.lineWidth = 1.4;
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = 1;
          }
          ctx.stroke();
        }

        // Back of end zone or playable top boundary
        ctx.beginPath();
        ctx.moveTo(leftSide, topBoundY);
        ctx.lineTo(rightSide, topBoundY);
        ctx.strokeStyle =
          endZoneBackY <= playableTopY
            ? 'rgba(34, 197, 94, 0.72)'
            : 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Yellow First Down line (when not Goal-to-Go)
        const isHurryUp = state.phase === 'HURRY_UP' && state.hurryUp;
        const fdAbsYd = isHurryUp
          ? state.hurryUp.targetYardLine + state.hurryUp.adv.nextYardsToGo
          : yardLine + (state.yardsToGo || 10);
        const fdLocalY = fdAbsYd - yardLine;
        const isGoalToGo = fdAbsYd >= GAME.DRILL_GOAL_LINE_YARD;
        if (!isGoalToGo && fdLocalY > 0 && fdLocalY <= playableTopY) {
          const fdY = this.worldToCanvas(0, fdLocalY).y;
          ctx.beginPath();
          ctx.moveTo(leftSide, fdY);
          ctx.lineTo(rightSide, fdY);
          ctx.strokeStyle = 'rgba(234, 179, 8, 0.9)';
          ctx.lineWidth = 2.4;
          ctx.stroke();

          const fdFontSize = Math.max(9, Math.round(this.scale * 0.9));
          ctx.font = `800 ${fdFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.fillStyle = 'rgba(234, 179, 8, 0.92)';
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          ctx.fillText('1ST', leftSide + 6, fdY - fdFontSize * 0.85);
          ctx.textAlign = 'right';
          ctx.fillText('1ST', rightSide - 6, fdY - fdFontSize * 0.85);
        }

        // Draw crisp current LOS at y = 0 (hidden during HURRY_UP while NEW LOS glides into y = 0)
        if (!isHurryUp) {
          ctx.beginPath();
          ctx.moveTo(leftSide, losYPos);
          ctx.lineTo(rightSide, losYPos);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      } else {
        for (let yd = -5; yd <= FIELD.PLAYABLE_DEPTH; yd += 5) {
          const py = this.worldToCanvas(0, yd).y;
          ctx.beginPath();
          ctx.moveTo(leftSide, py);
          ctx.lineTo(rightSide, py);

          if (yd === 0) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
            ctx.lineWidth = 2.5;
          } else if (yd === FIELD.PLAYABLE_DEPTH) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 2.2;
          } else if (yd % 10 === 0) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
            ctx.lineWidth = 1.4;
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = 1;
          }
          ctx.stroke();
        }
      }

      // Sidelines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftSide, viewTopY);
      ctx.lineTo(leftSide, viewBotY);
      ctx.moveTo(rightSide, viewTopY);
      ctx.lineTo(rightSide, viewBotY);
      ctx.stroke();

      // Yardage numbers
      const numFontSize = Math.max(11, Math.round(this.scale * 1.45));
      ctx.font = `700 ${numFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      const leftNumX = this.worldToCanvas(5.5, 0).x;
      const rightNumX = this.worldToCanvas(FIELD.WIDTH - 5.5, 0).x;

      if (isDrill) {
        for (let absYd = 10; absYd <= 90; absYd += 10) {
          const localY = absYd - yardLine;
          if (localY < FIELD.VIEW_MIN_Y + 2 || localY > playableTopY) continue;
          const py = this.worldToCanvas(0, localY).y;
          ctx.fillStyle = absYd === 50
            ? 'rgba(255, 255, 255, 0.56)'
            : 'rgba(255, 255, 255, 0.34)';
          const displayNum = absYd <= 50 ? absYd : 100 - absYd;
          ctx.fillText(String(displayNum), leftNumX, py - numFontSize * 0.75);
          ctx.fillText(String(displayNum), rightNumX, py - numFontSize * 0.75);
        }
      } else {
        for (let yd = 10; yd <= FIELD.PLAYABLE_DEPTH; yd += 10) {
          const py = this.worldToCanvas(0, yd).y;
          ctx.fillStyle = yd === FIELD.PLAYABLE_DEPTH
            ? 'rgba(255, 255, 255, 0.72)'
            : 'rgba(255, 255, 255, 0.34)';
          const label = String(yd);
          ctx.fillText(label, leftNumX, py - numFontSize * 0.75);
          ctx.fillText(label, rightNumX, py - numFontSize * 0.75);
        }
      }

      // LOS marker (hidden during HURRY_UP while NEW LOS glides into y = 0)
      if (!(state && state.phase === 'HURRY_UP')) {
        const losY = this.worldToCanvas(0, 0).y;
        const losFontSize = Math.max(9, Math.round(this.scale * 0.95));
        ctx.font = `700 ${losFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.textAlign = 'left';
        ctx.fillText('LOS', leftSide + 6, losY + losFontSize * 1.05);
        ctx.textAlign = 'right';
        ctx.fillText('LOS', rightSide - 6, losY + losFontSize * 1.05);
      }
    }

    _drawRoutes(ctx, receivers, alpha = 1.0) {
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const wr of receivers) {
        const { traversed, remaining } = wr.getRouteSplit();

        if (traversed.length >= 2) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.lineWidth = Math.max(1.5, this.scale * 0.16);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          traversed.forEach((pt, idx) => {
            const p = this.worldToCanvas(pt.x, pt.y);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.restore();
        }

        if (remaining.length >= 2) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.lineWidth = Math.max(1.7, this.scale * 0.17);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.setLineDash([Math.max(5, this.scale * 0.55), Math.max(4, this.scale * 0.4)]);
          ctx.beginPath();
          remaining.forEach((pt, idx) => {
            const p = this.worldToCanvas(pt.x, pt.y);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.setLineDash([]);

          const prev = remaining[remaining.length - 2];
          const end = remaining[remaining.length - 1];
          const pPrev = this.worldToCanvas(prev.x, prev.y);
          const pEnd = this.worldToCanvas(end.x, end.y);
          const angle = Math.atan2(pEnd.y - pPrev.y, pEnd.x - pPrev.x);
          const headLen = Math.max(6, this.scale * 0.65);

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
          ctx.lineWidth = Math.max(1.7, this.scale * 0.17);
          ctx.beginPath();
          ctx.moveTo(
            pEnd.x - headLen * Math.cos(angle - Math.PI / 6),
            pEnd.y - headLen * Math.sin(angle - Math.PI / 6)
          );
          ctx.lineTo(pEnd.x, pEnd.y);
          ctx.lineTo(
            pEnd.x - headLen * Math.cos(angle + Math.PI / 6),
            pEnd.y - headLen * Math.sin(angle + Math.PI / 6)
          );
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    _drawHurryUpMarkers(ctx, hurryUp) {
      const leftSide = this.worldToCanvas(0, 0).x;
      const rightSide = this.worldToCanvas(FIELD.WIDTH, 0).x;
      const losY = this.worldToCanvas(0, hurryUp.newLosY).y;

      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(leftSide, losY);
      ctx.lineTo(rightSide, losY);
      ctx.stroke();
      ctx.setLineDash([]);

      const fontSize = Math.max(9, Math.round(this.scale * 0.95));
      ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(234, 179, 8, 0.9)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('NEW LOS', leftSide + 6, losY - fontSize * 0.9);
      ctx.textAlign = 'right';
      ctx.fillText('NEW LOS', rightSide - 6, losY - fontSize * 0.9);

      // Subtle target spots where QB and receivers are sprinting to get set
      const spots = [hurryUp.qbTarget, ...hurryUp.wrTargets];
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.35)';
      ctx.lineWidth = 1.2;
      for (const spot of spots) {
        const p = this.worldToCanvas(spot.x, spot.y);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(4, this.scale * 0.55), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawHurryUpBanner(ctx) {
      const cx = this.cssWidth / 2;
      const cy = this.cssHeight * 0.88;
      const bandW = Math.min(this.cssWidth - 32, 340);
      const bandH = 44;

      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.fillRect(cx - bandW / 2, cy - bandH / 2, bandW, bandH);
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - bandW / 2, cy - bandH / 2, bandW, bandH);

      ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = '#eab308';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HURRY UP — GETTING SET AT NEW LOS...', cx, cy);
      ctx.restore();
    }

    _drawCatchRanges(ctx, state, alpha) {
      const playableTopY = this._getPlayableTopY(state);
      const coreR = CATCH.ON_TARGET_RADIUS * this.scale;
      const midR = CATCH.MID_ZONE_RADIUS * this.scale;
      const outerR = CATCH.OUTER_RADIUS * this.scale;

      // 1. Defender contest & interception ranges
      if (state.defenders && state.defenders.length > 0) {
        for (const def of state.defenders) {
          if (!def.isEligible(playableTopY)) continue;
          const pos = this.worldToCanvas(def.x, def.y);

          ctx.save();
          // Outer knockdown / contest halo
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, outerR, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.04 * alpha).toFixed(3)})`;
          ctx.fill();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = `rgba(239, 68, 68, ${(0.34 * alpha).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.setLineDash([]);

          // Inner high-INT danger zone
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, coreR, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.11 * alpha).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(239, 68, 68, ${(0.55 * alpha).toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2. Receiver 3-tier concentric placement-quality zones
      // Green = high catch score (inner sweet spot), Yellow = medium, Red = low / outer halo
      for (const wr of state.receivers) {
        if (!wr.isEligible(playableTopY)) continue;
        const pos = this.worldToCanvas(wr.x, wr.y);

        ctx.save();

        // Outer Red band (midR .. outerR) — low catch score / diving catch
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, outerR, 0, Math.PI * 2);
        ctx.arc(pos.x, pos.y, midR, 0, Math.PI * 2, true);
        ctx.fillStyle = hexToRgba('#ef4444', +(0.08 * alpha).toFixed(3));
        ctx.fill('evenodd');

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, outerR, 0, Math.PI * 2);
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = hexToRgba('#ef4444', +(0.48 * alpha).toFixed(3));
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.setLineDash([]);

        // Middle Yellow band (coreR .. midR) — medium catch score
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, midR, 0, Math.PI * 2);
        ctx.arc(pos.x, pos.y, coreR, 0, Math.PI * 2, true);
        ctx.fillStyle = hexToRgba('#eab308', +(0.11 * alpha).toFixed(3));
        ctx.fill('evenodd');

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, midR, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba('#eab308', +(0.54 * alpha).toFixed(3));
        ctx.lineWidth = 1.15;
        ctx.stroke();

        // Inner Green sweet spot (0 .. coreR) — high catch score
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, coreR, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba('#22c55e', +(0.17 * alpha).toFixed(3));
        ctx.fill();
        ctx.strokeStyle = hexToRgba('#22c55e', +(0.72 * alpha).toFixed(3));
        ctx.lineWidth = 1.35;
        ctx.stroke();

        ctx.restore();
      }
    }

    _drawDefenders(ctx, state) {
      if (!state.defenders || state.defenders.length === 0) return;

      for (const def of state.defenders) {
        const pos = this.worldToCanvas(def.x, def.y);
        const arm = Math.max(5.5, def.radius * this.scale * 0.92);
        const isPlaymaker =
          state.phase === 'TURN_RESULT' &&
          state.lastResult &&
          state.lastResult.defenderId === def.id;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(2.2, this.scale * 0.24);

        const isActiveBlitzer =
          def.behavior === 'blitz' &&
          (state.phase === 'PLAYING' ||
            state.phase === 'BALL_IN_FLIGHT' ||
            state.phase === 'TURN_RESULT');

        if (isPlaymaker && state.lastResult.type === 'INTERCEPTION') {
          ctx.strokeStyle = '#ef4444';
        } else if (isPlaymaker) {
          ctx.strokeStyle = '#ffffff';
        } else if (isActiveBlitzer) {
          ctx.strokeStyle = 'rgba(248, 130, 130, 0.92)';
        } else {
          ctx.strokeStyle = 'rgba(220, 220, 220, 0.85)';
        }

        ctx.beginPath();
        ctx.moveTo(pos.x - arm, pos.y - arm);
        ctx.lineTo(pos.x + arm, pos.y + arm);
        ctx.moveTo(pos.x + arm, pos.y - arm);
        ctx.lineTo(pos.x - arm, pos.y + arm);
        ctx.stroke();

        if (isPlaymaker) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, arm + 5, 0, Math.PI * 2);
          ctx.strokeStyle =
            state.lastResult.type === 'INTERCEPTION' ? '#ef4444' : '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else if (def.freezeTimer > 0) {
          // Subtle pulse ring showing defender bit on the pump fake
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, arm + 4, 0, Math.PI * 2);
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.restore();
      }
    }

    _drawYacTrail(ctx, yac) {
      if (!yac.trail || yac.trail.length < 2) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.72)';
      ctx.lineWidth = Math.max(2.2, this.scale * 0.24);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([Math.max(4, this.scale * 0.45), Math.max(3, this.scale * 0.3)]);
      ctx.beginPath();
      yac.trail.forEach((pt, idx) => {
        const p = this.worldToCanvas(pt.x, pt.y);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    _drawYacCarrierOverlay(ctx, yac) {
      const wr = yac.wr;
      if (!wr) return;
      const pos = this.worldToCanvas(wr.x, wr.y);
      const r = wr.radius * this.scale;
      const gained = Math.max(0, wr.y - yac.startY);

      ctx.save();
      // Glowing green stride ring around the ball carrier
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 3.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Football tucked on the running receiver
      const heldX = pos.x + r * 0.85;
      const heldY = pos.y - r * 0.35;
      ctx.beginPath();
      ctx.ellipse(heldX, heldY, r * 0.42, r * 0.26, -Math.PI / 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Live In-Stride YAC counter above the runner
      const fontSize = Math.max(7, Math.round(this.scale * 0.78));
      ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#22c55e';
      ctx.fillText(`IN STRIDE +${gained.toFixed(1)} YDS`, pos.x, pos.y - r - 6);
      ctx.restore();
    }

    _drawPumpFakeFx(ctx, qb, fx) {
      const pos = this.worldToCanvas(qb.x, qb.y);
      const progress = 1 - fx.timer / fx.duration;
      const alpha = Math.max(0, 1 - progress);
      const ringR = (qb.radius + progress * 3.2) * this.scale;

      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.75 * alpha).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = '800 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.9 * alpha).toFixed(3)})`;
      ctx.fillText('PUMP FAKE!', pos.x, pos.y - qb.radius * this.scale - 14);
      ctx.restore();
    }

    _drawPlayers(ctx, state) {
      // Draw Quarterback
      const qb = state.qb;
      const qbPos = this.worldToCanvas(qb.x, qb.y);
      const qbR = qb.radius * this.scale;
      const qbScrambling =
        state.phase === 'RPO_RUN' && Boolean(state.run && state.run.isScramble);
      const qbScrambleReady =
        state.phase === 'PLAYING' &&
        !state.throwCharge &&
        (!state.rb || !state.rb.rpoOpen) &&
        state.sackTimer > 0.35;

      ctx.save();
      if (qbScrambleReady) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.012);
        ctx.beginPath();
        ctx.arc(qbPos.x, qbPos.y, qbR + 5 + pulse * 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.5 + pulse * 0.4).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.font = `800 ${Math.max(8, Math.round(this.scale * 0.72))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('SCRAMBLE', qbPos.x, qbPos.y + qbR + 8);
      } else if (qbScrambling) {
        ctx.beginPath();
        ctx.arc(qbPos.x, qbPos.y, qbR + 4, 0, Math.PI * 2);
        ctx.strokeStyle =
          state.run && state.run.timingTier === 'GREEN'
            ? 'rgba(34, 197, 94, 0.95)'
            : 'rgba(251, 191, 36, 0.9)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(qbPos.x, qbPos.y, qbR + 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(qbPos.x, qbPos.y, qbR, 0, Math.PI * 2);
      ctx.fillStyle = qbScrambling ? '#22c55e' : '#ffffff';
      ctx.fill();

      if (
        !state.ball &&
        (state.phase === 'PRE_SNAP' || state.phase === 'PLAYING' || qbScrambling)
      ) {
        const heldX = qbPos.x + qbR * 0.95;
        const heldY = qbPos.y - qbR * 0.4;
        ctx.beginPath();
        ctx.ellipse(heldX, heldY, qbR * 0.42, qbR * 0.26, -Math.PI / 4, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();

      // Draw Running Back (RPO option in backfield / active ball carrier)
      if (state.rb && state.phase !== 'HURRY_UP') {
        const rb = state.rb;
        const rbPos = this.worldToCanvas(rb.x, rb.y);
        const rbR = (rb.radius || 0.85) * this.scale;
        const isCarrying =
          state.phase === 'RPO_RUN' && !(state.run && state.run.isScramble);
        const isRpoWindow = state.phase === 'PLAYING' && rb.rpoOpen;

        ctx.save();
        // Pulsing cyan ring during RPO handoff window so player clearly sees they can click RB to hand off
        if (isRpoWindow) {
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.014);
          ctx.beginPath();
          ctx.arc(rbPos.x, rbPos.y, rbR + 5 + pulse * 4, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.55 + pulse * 0.4).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.font = `800 ${Math.max(9, Math.round(this.scale * 0.78))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillStyle = '#38bdf8';
          ctx.fillText('RUN', rbPos.x, rbPos.y - rbR - 7);
        } else if (isCarrying) {
          ctx.beginPath();
          ctx.arc(rbPos.x, rbPos.y, rbR + 4, 0, Math.PI * 2);
          ctx.strokeStyle =
            state.run && state.run.timingTier === 'GREEN'
              ? 'rgba(34, 197, 94, 0.95)'
              : 'rgba(56, 189, 248, 0.85)';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(rbPos.x, rbPos.y, rbR, 0, Math.PI * 2);
        ctx.fillStyle = isCarrying ? '#22c55e' : '#ffffff';
        ctx.fill();
        ctx.strokeStyle = isRpoWindow ? '#38bdf8' : '#000000';
        ctx.lineWidth = isRpoWindow ? 1.8 : 1.2;
        ctx.stroke();

        if (rbR >= 6) {
          ctx.fillStyle = '#000000';
          ctx.font = `900 ${Math.max(8, Math.round(rbR * 0.95))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('RB', rbPos.x, rbPos.y + 0.5);
        }

        if (isCarrying) {
          const heldX = rbPos.x + rbR * 0.9;
          const heldY = rbPos.y - rbR * 0.35;
          ctx.beginPath();
          ctx.ellipse(heldX, heldY, rbR * 0.42, rbR * 0.26, -Math.PI / 4, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw Receivers (WR & TE)
      const playableTopY = this._getPlayableTopY(state);
      for (const wr of state.receivers) {
        const pos = this.worldToCanvas(wr.x, wr.y);
        const r = wr.radius * this.scale;
        const eligible = state.phase === 'HURRY_UP' ? true : wr.isEligible(playableTopY);

        // Dynamic live coverage color (reflects CBs, LBs & Safeties throughout the play)
        let fillColor = '#ffffff';
        const covTier = wr.liveCoverage || wr.coverage;
        if (
          state.coverageColorsMode !== 'off' &&
          state.coverageRevealed &&
          covTier &&
          DEFENSE.COLORS[covTier]
        ) {
          fillColor = DEFENSE.COLORS[covTier];
        }

        ctx.save();
        ctx.globalAlpha = eligible ? 1.0 : 0.26;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
        ctx.fillStyle = fillColor;
        ctx.fill();

        // Subtle inner indicator for Tight End (TE)
        if (wr.role === 'TE') {
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = Math.max(1.4, this.scale * 0.14);
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * 0.56, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Highlight catching receiver on completion
        if (
          state.phase === 'TURN_RESULT' &&
          state.lastResult &&
          state.lastResult.catcherId === wr.id
        ) {
          ctx.globalAlpha = 1.0;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawRunUnderlay(ctx, run, hoverPoint = null) {
      const rb = run.rb;
      if (!rb) return;

      // RB run trail during RUN_OUT
      if (rb.trail && rb.trail.length > 1) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < rb.trail.length; i++) {
          const p = this.worldToCanvas(rb.trail[i].x, rb.trail[i].y);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle =
          run.timingTier === 'GREEN'
            ? 'rgba(34, 197, 94, 0.78)'
            : run.timingTier === 'RED'
            ? 'rgba(239, 68, 68, 0.55)'
            : 'rgba(234, 179, 8, 0.65)';
        ctx.lineWidth = Math.max(2.4, this.scale * 0.24);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }

      // Draw O-line blockers & D-line rushers in the trenches
      if (run.oLine) {
        ctx.save();
        for (const ol of run.oLine) {
          const p = this.worldToCanvas(ol.x, ol.y);
          const r = ol.radius * this.scale;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.fill();
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (run.dLine) {
        ctx.save();
        for (const dl of run.dLine) {
          const p = this.worldToCanvas(dl.x, dl.y);
          const r = dl.radius * this.scale;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = '#18181b';
          ctx.fill();
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.restore();
      }

      // GAP_SELECT: draw 3 glowing clickable gap arrows (LEFT / MIDDLE / RIGHT)
      if (run.stage === 'GAP_SELECT' && run.lanes) {
        let hoveredId = null;
        if (hoverPoint) {
          let bestDx = Infinity;
          for (const lane of run.lanes) {
            const dx = Math.abs(hoverPoint.x - lane.x);
            if (dx < bestDx) {
              bestDx = dx;
              hoveredId = lane.id;
            }
          }
        }
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.01);

        for (const lane of run.lanes) {
          const isHov = lane.id === hoveredId;
          const base = this.worldToCanvas(lane.x, 0.5);
          const tip = this.worldToCanvas(lane.x, 7.2);
          const headW = Math.max(12, this.scale * 1.6);
          const headH = Math.max(12, this.scale * 1.5);

          ctx.save();
          // Subtle lane highlight column
          const colW = Math.max(36, this.scale * 5.8);
          ctx.fillStyle = isHov
            ? 'rgba(56, 189, 248, 0.22)'
            : `rgba(56, 189, 248, ${(0.08 + pulse * 0.05).toFixed(3)})`;
          ctx.fillRect(base.x - colW / 2, tip.y - 6, colW, base.y - tip.y + 12);

          // Arrow shaft
          ctx.strokeStyle = isHov ? '#38bdf8' : 'rgba(56, 189, 248, 0.78)';
          ctx.lineWidth = isHov ? 4.5 : 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(base.x, base.y);
          ctx.lineTo(tip.x, tip.y + headH * 0.5);
          ctx.stroke();

          // Arrowhead
          ctx.fillStyle = isHov ? '#38bdf8' : 'rgba(56, 189, 248, 0.85)';
          ctx.beginPath();
          ctx.moveTo(tip.x, tip.y);
          ctx.lineTo(tip.x - headW / 2, tip.y + headH);
          ctx.lineTo(tip.x + headW / 2, tip.y + headH);
          ctx.closePath();
          ctx.fill();

          // Label pill under arrow
          const label = `${lane.label} [${lane.keyHint}]`;
          ctx.font = `900 ${Math.max(10, Math.round(this.scale * 0.9))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = isHov ? '#38bdf8' : 'rgba(0, 0, 0, 0.78)';
          ctx.fillRect(base.x - tw / 2 - 6, base.y + 4, tw + 12, 18);
          ctx.fillStyle = isHov ? '#000000' : '#ffffff';
          ctx.fillText(label, base.x, base.y + 7);
          ctx.restore();
        }
      } else if (run.stage === 'TIMING' && run.selectedLane) {
        // Highlight selected lane arrow while timing meter sweeps
        const lane = run.selectedLane;
        const base = this.worldToCanvas(lane.x, 0.5);
        const tip = this.worldToCanvas(lane.x, 6.8);
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.75)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();
        ctx.restore();
      } else if (run.stage === 'JUKE_TIMING' && rb) {
        // Pulsing cyan/green ring around ball carrier during juke timing
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.015);
        const p = this.worldToCanvas(rb.x, rb.y);
        const isFinalJuke = run.jukeAttempt >= run.jukeMax;
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, this.scale * (1.35 + pulse * 0.45), 0, Math.PI * 2);
        ctx.strokeStyle = isFinalJuke
          ? `rgba(34, 197, 94, ${(0.55 + pulse * 0.4).toFixed(3)})`
          : `rgba(56, 189, 248, ${(0.55 + pulse * 0.4).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawRunOverlay(ctx, run) {
      if (run.breakFx && run.rb) {
        const fx = run.breakFx;
        const alpha = fx.timer / Math.max(0.01, fx.duration);
        const expand = (1 - alpha) * this.scale * 2.5;
        const p = this.worldToCanvas(run.rb.x, run.rb.y);
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, this.scale * 1.0 + expand, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(34, 197, 94, ${(alpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = 2.8;
        ctx.stroke();

        ctx.font = `900 ${Math.max(11, Math.round(this.scale * 1.05))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = `rgba(34, 197, 94, ${Math.min(1, alpha * 1.25).toFixed(3)})`;
        ctx.fillText(fx.label || 'BROKEN TACKLE!', p.x, p.y - this.scale * 1.4);
        ctx.restore();
      }
    }

    _drawRunBanner(ctx, run) {
      const isCompact = this.cssWidth < 500;
      const cx = this.cssWidth / 2;

      if (run.stage === 'GAP_SELECT') {
        const topY = isCompact ? 24 : 30;
        const label = isCompact
          ? 'PICK GAP: TAP LEFT • MIDDLE • RIGHT'
          : 'READ THE DEFENSE — CLICK GAP OR PRESS [1] LEFT  [2] MID  [3] RIGHT';
        ctx.save();
        ctx.font = `800 ${isCompact ? 11 : 13}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = Math.min(this.cssWidth - 28, ctx.measureText(label).width);
        const boxW = tw + 28;
        const boxH = isCompact ? 32 : 36;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
        ctx.fillRect(cx - boxW / 2, topY - boxH / 2, boxW, boxH);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cx - boxW / 2, topY - boxH / 2, boxW, boxH);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(label, cx, topY - 3, this.cssWidth - 36);

        // Mini countdown bar along bottom of pill
        const ratio = Math.max(0, Math.min(1, run.gapTimer / 2.4));
        ctx.fillStyle = ratio < 0.3 ? '#ef4444' : '#38bdf8';
        ctx.fillRect(cx - boxW / 2 + 2, topY + boxH / 2 - 4, (boxW - 4) * ratio, 3);
        ctx.restore();
        return;
      }

      if (run.stage === 'TIMING') {
        // Bold horizontal Break-Tackle Timing Meter near bottom center
        const barW = Math.min(360, this.cssWidth - 36);
        const barH = isCompact ? 26 : 30;
        const barX = cx - barW / 2;
        const barY = this.cssHeight - (isCompact ? 84 : 104);

        ctx.save();
        // Card backdrop
        const cardPadX = 16;
        const cardTop = barY - 38;
        const cardH = barH + 66;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
        ctx.fillRect(barX - cardPadX, cardTop, barW + cardPadX * 2, cardH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(barX - cardPadX, cardTop, barW + cardPadX * 2, cardH);

        // Header showing box read (OPEN LANE! / BALANCED BOX / STACKED BOX! / RUN KEYED!)
        const boxColor =
          run.boxLabel === 'OPEN LANE!'
            ? '#22c55e'
            : run.boxLabel && (run.boxLabel.includes('STACKED') || run.boxLabel.includes('KEYED'))
            ? '#ef4444'
            : '#eab308';
        ctx.font = `900 ${isCompact ? 12 : 14}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = boxColor;
        const lanePrefix = run.isScramble
          ? `QB SCRAMBLE ${run.selectedLane ? run.selectedLane.label : ''}`
          : run.selectedLane
          ? run.selectedLane.label
          : 'RUN';
        ctx.fillText(
          `${lanePrefix.trim()}  •  ${run.boxLabel}`,
          cx,
          barY - 19
        );

        // Red base bar
        ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.fillRect(barX, barY, barW, barH);

        // Yellow solid zone
        const yLeft = Math.max(0, run.sweetSpot - run.yellowHalf);
        const yRight = Math.min(1, run.sweetSpot + run.yellowHalf);
        ctx.fillStyle = 'rgba(234, 179, 8, 0.88)';
        ctx.fillRect(barX + yLeft * barW, barY, (yRight - yLeft) * barW, barH);

        // Green break-tackle sweet spot
        const gLeft = Math.max(0, run.sweetSpot - run.greenHalf);
        const gRight = Math.min(1, run.sweetSpot + run.greenHalf);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(barX + gLeft * barW, barY, (gRight - gLeft) * barW, barH);

        // Bar border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(barX, barY, barW, barH);

        // Sweeping cursor needle
        const needleX = barX + run.meterPos * barW;
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 10;
        ctx.fillRect(needleX - 3, barY - 5, 6, barH + 10);
        ctx.shadowBlur = 0;

        // Bottom prompt
        ctx.font = `700 ${isCompact ? 10 : 12}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.fillText(
          isCompact ? 'TAP ANYWHERE TO HIT THE HOLE!' : 'CLICK OR PRESS SPACE TO HIT THE HOLE!',
          cx,
          barY + barH + 16
        );
        ctx.restore();
        return;
      }

      if (run.stage === 'JUKE_TIMING') {
        // Experimental Juke Meter (1x back-and-forth, shifting green zone, random bar angle & start side)
        const angle = typeof run.jukeBarAngle === 'number' ? run.jukeBarAngle : 0;
        const barW = Math.min(280, this.cssWidth - 64, Math.max(150, this.cssHeight * 0.36));
        const barH = isCompact ? 26 : 30;
        const isFinalJuke = run.jukeAttempt >= run.jukeMax;
        const accentStroke = isFinalJuke ? 'rgba(34, 197, 94, 0.85)' : 'rgba(56, 189, 248, 0.78)';

        // Compute exact vertical half-extent of the rotated bar so it never clips header or bottom
        const rotHalfH =
          (Math.abs(Math.sin(angle)) * (barW + 18) + Math.abs(Math.cos(angle)) * (barH + 18)) * 0.5;
        const bottomPromptY = this.cssHeight - (isCompact ? 26 : 32);
        const barCenterY = Math.max(
          92 + rotHalfH,
          Math.min(bottomPromptY - 26 - rotHalfH, this.cssHeight * 0.62)
        );
        const headerCardW = Math.min(340, this.cssWidth - 28);
        const headerCardH = 48;
        const headerCardTop = Math.max(12, barCenterY - rotHalfH - headerCardH - 12);

        ctx.save();
        // Unrotated header card (Title + 5 progress pips)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
        ctx.fillRect(cx - headerCardW / 2, headerCardTop, headerCardW, headerCardH);
        ctx.strokeStyle = accentStroke;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cx - headerCardW / 2, headerCardTop, headerCardW, headerCardH);

        ctx.font = `900 ${isCompact ? 12 : 14}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isFinalJuke ? '#22c55e' : '#38bdf8';
        const headerText = isFinalJuke
          ? `JUKE ${run.jukeAttempt} / ${run.jukeMax}  •  BIG RUN CHANCE!`
          : `JUKE ${run.jukeAttempt} / ${run.jukeMax}  •  HIT GREEN TO KEEP GOING`;
        ctx.fillText(headerText, cx, headerCardTop + 16, headerCardW - 16);

        // 5 progress pips
        const totalPips = run.jukeMax || 5;
        const pipGap = 18;
        const pipsStartX = cx - ((totalPips - 1) * pipGap) / 2;
        const pipY = headerCardTop + 36;
        for (let i = 0; i < totalPips; i++) {
          const px = pipsStartX + i * pipGap;
          const completed = i < run.jukeSuccesses;
          const isCurrent = i === run.jukeAttempt - 1;
          ctx.beginPath();
          ctx.arc(px, pipY, isCurrent ? 5.2 : 4.2, 0, Math.PI * 2);
          if (completed) {
            ctx.fillStyle = '#22c55e';
            ctx.fill();
          } else if (isCurrent) {
            ctx.fillStyle = isFinalJuke ? 'rgba(34, 197, 94, 0.35)' : 'rgba(56, 189, 248, 0.35)';
            ctx.fill();
            ctx.strokeStyle = isFinalJuke ? '#22c55e' : '#38bdf8';
            ctx.lineWidth = 2;
            ctx.stroke();
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }

        // Rotated Juke Bar at (cx, barCenterY)
        ctx.save();
        ctx.translate(cx, barCenterY);
        ctx.rotate(angle);

        const halfW = barW / 2;
        const halfH = barH / 2;

        // Backing plate behind rotated bar
        ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
        ctx.fillRect(-halfW - 9, -halfH - 9, barW + 18, barH + 18);
        ctx.strokeStyle = accentStroke;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-halfW - 9, -halfH - 9, barW + 18, barH + 18);

        // Red base bar
        ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.fillRect(-halfW, -halfH, barW, barH);

        // Yellow caution zone
        const yLeft = Math.max(0, run.sweetSpot - run.yellowHalf);
        const yRight = Math.min(1, run.sweetSpot + run.yellowHalf);
        ctx.fillStyle = 'rgba(234, 179, 8, 0.82)';
        ctx.fillRect(-halfW + yLeft * barW, -halfH, (yRight - yLeft) * barW, barH);

        // Green shifting juke sweet spot
        const gLeft = Math.max(0, run.sweetSpot - run.greenHalf);
        const gRight = Math.min(1, run.sweetSpot + run.greenHalf);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(-halfW + gLeft * barW, -halfH, (gRight - gLeft) * barW, barH);

        // Forced-fumble danger region (15% of bar, can interrupt yellow/green anywhere)
        if (run.fumbleZone) {
          const fX = -halfW + run.fumbleZone.start * barW;
          const fW = (run.fumbleZone.end - run.fumbleZone.start) * barW;
          ctx.save();
          ctx.beginPath();
          ctx.rect(fX, -halfH, fW, barH);
          ctx.clip();

          // Deep crimson base
          ctx.fillStyle = '#7f1d1d';
          ctx.fillRect(fX, -halfH, fW, barH);

          // Diagonal hazard stripes
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
          ctx.lineWidth = 4;
          for (let sx = fX - barH; sx < fX + fW + barH; sx += 10) {
            ctx.beginPath();
            ctx.moveTo(sx, -halfH);
            ctx.lineTo(sx + barH, halfH);
            ctx.stroke();
          }

          // Compact "FMB" tag centered in the danger zone
          ctx.font = `900 ${isCompact ? 9 : 10}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fef2f2';
          ctx.fillText('FMB', fX + fW / 2, 0);
          ctx.restore();

          // Crisp danger border around the fumble zone
          ctx.strokeStyle = '#fca5a5';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(fX, -halfH, fW, barH);
        }

        // Bar border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-halfW, -halfH, barW, barH);

        // Sweeping cursor needle
        const needleX = -halfW + run.meterPos * barW;
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 10;
        ctx.fillRect(needleX - 3, -halfH - 5, 6, barH + 10);
        ctx.shadowBlur = 0;

        // Small directional triangle showing current sweep direction
        const dir = run.meterDir >= 0 ? 1 : -1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(needleX + dir * 10, 0);
        ctx.lineTo(needleX + dir * 4, -5);
        ctx.lineTo(needleX + dir * 4, 5);
        ctx.closePath();
        ctx.fill();

        ctx.restore();

        // Bottom prompt pill
        const promptText = isCompact ? 'TAP ANYWHERE TO JUKE!' : 'CLICK OR PRESS SPACE TO JUKE!';
        ctx.font = `700 ${isCompact ? 10 : 12}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        const promptW = ctx.measureText(promptText).width + 24;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
        ctx.fillRect(cx - promptW / 2, bottomPromptY - 12, promptW, 24);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fillText(promptText, cx, bottomPromptY);
        ctx.restore();
      }
    }

    _drawAimPreview(ctx, pt) {
      if (pt.x < -1 || pt.x > FIELD.WIDTH + 1 || pt.y < -2 || pt.y > FIELD.VIEW_MAX_Y) {
        return;
      }
      const pos = this.worldToCanvas(pt.x, pt.y);
      const r = Math.max(7, this.scale * 0.8);

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.stroke();

      const yds = Math.max(0, Math.min(FIELD.PLAYABLE_DEPTH, Math.round(pt.y)));
      ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${yds} YD`, pos.x + r + 5, pos.y);
      ctx.restore();
    }

    _drawThrowCharge(ctx, charge) {
      const pos = this.worldToCanvas(charge.x, charge.y);
      const baseR = Math.max(10, this.scale * 1.15);
      const loft = charge.loft;

      ctx.save();
      // Base target circle
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, baseR, 0, Math.PI * 2);
      ctx.stroke();

      // Loft progress arc
      if (loft > 0.02) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(
          pos.x,
          pos.y,
          baseR + 4,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * loft
        );
        ctx.stroke();
      }

      const tag = loft < 0.25 ? 'BULLET' : loft > 0.65 ? 'LOB' : 'TOUCH';
      ctx.font = '800 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, pos.x + baseR + 8, pos.y);
      ctx.restore();
    }

    _drawReplayGhost(ctx, ball, result) {
      const trail = ball.trail;
      if (!trail || trail.length < 2) return;

      ctx.save();
      // Dotted flight arc trail (dot radius subtly reflects ball elevation Z)
      for (let i = 0; i < trail.length; i += 2) {
        const pt = trail[i];
        const p = this.worldToCanvas(pt.x, pt.y);
        const r = Math.max(1.5, (1.5 + (pt.z / 24) * 2.5));
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Highlight impact/catch point ring
      if (result && result.impactPoint) {
        const imp = this.worldToCanvas(result.impactPoint.x, result.impactPoint.y);
        const ringColor =
          result.type === 'COMPLETE'
            ? 'rgba(34, 197, 94, 0.7)'
            : result.type === 'INTERCEPTION'
              ? 'rgba(239, 68, 68, 0.75)'
              : 'rgba(255, 255, 255, 0.45)';
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(imp.x, imp.y, Math.max(10, this.scale * 1.1), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawTargetReticle(ctx, target) {
      const pos = this.worldToCanvas(target.x, target.y);
      const outerR = Math.max(9, this.scale * 1.05);
      const innerR = Math.max(2, this.scale * 0.16);

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, outerR, 0, Math.PI * 2);
      ctx.stroke();

      const tick = outerR * 0.35;
      ctx.beginPath();
      ctx.moveTo(pos.x - outerR - tick, pos.y);
      ctx.lineTo(pos.x - outerR + 2, pos.y);
      ctx.moveTo(pos.x + outerR - 2, pos.y);
      ctx.lineTo(pos.x + outerR + tick, pos.y);
      ctx.moveTo(pos.x, pos.y - outerR - tick);
      ctx.lineTo(pos.x, pos.y - outerR + 2);
      ctx.moveTo(pos.x, pos.y + outerR - 2);
      ctx.lineTo(pos.x, pos.y + outerR + tick);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, innerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawBall(ctx, ball) {
      const pos = this.worldToCanvas(ball.x, ball.y);
      const baseR = BALL.BASE_RADIUS_YDS * this.scale;
      const canvasAngle = Math.atan2(-ball.dirY, ball.dirX);

      // Ground shadow at (x, y, z = 0)
      const shadowScale = Math.max(0.55, 1.0 - (ball.z / 28) * 0.45);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(canvasAngle);
      ctx.beginPath();
      ctx.ellipse(0, 0, baseR * 1.25 * shadowScale, baseR * 0.72 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(155, 155, 155, 0.32)';
      ctx.fill();
      ctx.restore();

      // Elevated football scaled by Z-height
      const zScale = 1.0 + (ball.z / 18.0) * 1.25;
      const rx = baseR * 1.35 * zScale;
      const ry = baseR * 0.78 * zScale;

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(canvasAngle);

      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(1.2, 1.5 * zScale * 0.65);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-rx * 0.38, 0);
      ctx.lineTo(rx * 0.38, 0);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(1, 1.1 * zScale * 0.65);
      ctx.stroke();

      ctx.restore();
    }

    _drawPreSnapDownDistance(ctx, state) {
      const cx = this.cssWidth / 2;
      const cy = this.cssHeight * 0.46;
      const mainSize = Math.max(36, Math.round(Math.min(this.cssWidth, this.cssHeight) * 0.11));
      const subSize = Math.max(13, Math.round(mainSize * 0.26));
      const isFourth = state.down === 4;

      const yd = Math.round(state.yardLine || 20);
      const spotText = yd === 50 ? 'AT THE 50' : yd < 50 ? `OWN ${yd}` : `OPP ${100 - yd}`;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = `900 ${mainSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = isFourth
        ? 'rgba(239, 68, 68, 0.36)'
        : 'rgba(255, 255, 255, 0.28)';
      ctx.fillText(state.downDistanceText, cx, cy);

      ctx.font = `800 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = isFourth
        ? 'rgba(239, 68, 68, 0.34)'
        : 'rgba(255, 255, 255, 0.24)';
      ctx.fillText(`BALL ON ${spotText}`, cx, cy + mainSize * 0.68);
      ctx.restore();
    }

    _drawCountdown(ctx, sackTimer, isBlitz) {
      const displayNum = Math.max(0, Math.ceil(sackTimer));
      const cx = this.cssWidth / 2;
      const cy = this.cssHeight * 0.46;
      const fontSize = Math.round(Math.min(this.cssWidth, this.cssHeight) * 0.32);

      ctx.save();
      ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (isBlitz) {
        ctx.fillStyle = displayNum <= 1 ? 'rgba(239, 68, 68, 0.34)' : 'rgba(239, 68, 68, 0.22)';
      } else {
        ctx.fillStyle = displayNum <= 1 ? 'rgba(255, 255, 255, 0.26)' : 'rgba(255, 255, 255, 0.16)';
      }
      ctx.fillText(String(displayNum), cx, cy);
      ctx.restore();
    }

    _drawBlitzBanner(ctx, elapsed, blitzType = 'lb') {
      const cx = this.cssWidth / 2;
      const cy = this.cssHeight * 0.22;
      const isCorner = blitzType === 'corner';
      const fontSize = Math.max(
        isCorner ? 22 : 26,
        Math.round(this.cssWidth * (isCorner ? 0.068 : 0.082))
      );
      const alpha = elapsed < 0.9 ? 0.96 : 0.65;

      ctx.save();
      ctx.font = `900 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
      ctx.fillText(isCorner ? 'CORNER BLITZ!!' : 'BLITZ!!', cx, cy);
      ctx.restore();
    }

    _drawWindStreaks(ctx, wind, windTime) {
      const count = wind.mode === 'torrential' ? 16 : 9;
      const dirX = Math.cos(wind.angle);
      const dirY = -Math.sin(wind.angle); // Canvas Y is inverted relative to world Y
      const speedPx = (40 + wind.mph * 8.5);
      const streakLen = 14 + wind.mph * 1.1;

      ctx.save();
      ctx.strokeStyle =
        wind.mph >= 20
          ? 'rgba(186, 230, 253, 0.14)'
          : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = wind.mph >= 20 ? 1.4 : 1.0;
      ctx.lineCap = 'round';
      ctx.beginPath();

      for (let i = 0; i < count; i++) {
        // Deterministic pseudo-random base coordinates per streak
        const seedX = ((i * 197.3) % 1) * this.cssWidth;
        const seedY = ((i * 311.7) % 1) * this.cssHeight;
        const phase = (i * 0.37) % 1;
        const travel = (windTime * speedPx + phase * 500);

        const x = ((seedX + dirX * travel) % this.cssWidth + this.cssWidth) % this.cssWidth;
        const y = ((seedY + dirY * travel) % this.cssHeight + this.cssHeight) % this.cssHeight;

        ctx.moveTo(x - dirX * streakLen * 0.5, y - dirY * streakLen * 0.5);
        ctx.lineTo(x + dirX * streakLen * 0.5, y + dirY * streakLen * 0.5);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawWindBadge(ctx, wind) {
      const compact = this.cssWidth < 460;
      const pad = compact ? 8 : 12;
      const boxW = compact ? 78 : 92;
      const boxH = compact ? 36 : 44;
      const x = this.cssWidth - boxW - pad;
      const y = pad;

      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(x, y, boxW, boxH);
      ctx.strokeStyle =
        wind.mph >= 20
          ? 'rgba(125, 211, 252, 0.6)'
          : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, boxW, boxH);

      // Rotating directional arrow (left side of badge)
      const cx = x + (compact ? 18 : 22);
      const cy = y + boxH / 2;
      const canvasAngle = -wind.angle;
      const arrowR = compact ? 9 : 11;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(canvasAngle);
      ctx.strokeStyle = wind.mph >= 20 ? '#7dd3fc' : '#ffffff';
      ctx.lineWidth = compact ? 1.7 : 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-arrowR, 0);
      ctx.lineTo(arrowR, 0);
      ctx.moveTo(arrowR - 4.5, -4);
      ctx.lineTo(arrowR, 0);
      ctx.lineTo(arrowR - 4.5, 4);
      ctx.stroke();
      ctx.restore();

      // Speed readout (right side of badge)
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${compact ? 11 : 13}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = wind.mph >= 20 ? '#7dd3fc' : '#ffffff';
      ctx.fillText(`${wind.mph} MPH`, x + (compact ? 33 : 40), y + (compact ? 14 : 17));

      ctx.font = `700 ${compact ? 8 : 9}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.fillText(wind.mode === 'torrential' ? 'GUST' : 'WIND', x + (compact ? 33 : 40), y + (compact ? 26 : 31));

      ctx.restore();
    }

    _drawPreSnapPrompt(ctx, state) {
      const pos = this.worldToCanvas(FIELD.WIDTH / 2, -2.5);
      const isCompact = this.cssWidth < 500;
      const fontSize = Math.max(10, Math.round(this.scale * 1.05));
      const audHint = !isCompact && state.audiblesRemaining > 0 ? '  •  [A] AUDIBLE' : '';
      const actionVerb = isCompact ? 'TAP TO SNAP' : 'CLICK TO SNAP';
      let prefix = state.playName;
      if ((state.mode === 'drill' || state.mode === 'full') && state.downDistanceText) {
        prefix = `${state.downDistanceText}  •  ${state.playName}`;
      }

      ctx.save();
      ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.fillText(`${prefix}  —  ${actionVerb}${audHint}`, pos.x, pos.y, this.cssWidth - 16);
      ctx.restore();
    }

    _drawResultBanner(ctx, state) {
      const result = state.lastResult;
      const isCompact = this.cssWidth < 500 || this.cssHeight < 460;
      const cx = this.cssWidth / 2;
      const bandH = isCompact
        ? Math.max(126, Math.min(168, this.cssHeight * 0.42))
        : Math.max(178, this.cssHeight * 0.28);
      const cy = Math.min(
        this.cssHeight - bandH / 2 - 4,
        this.cssHeight * (isCompact ? 0.72 : 0.77)
      );
      this.lastResultBannerRect = {
        top: cy - bandH / 2,
        bottom: cy + bandH / 2,
        height: bandH,
      };
      const maxTextW = this.cssWidth - 20;

      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
      ctx.fillRect(0, cy - bandH / 2, this.cssWidth, bandH);

      ctx.strokeStyle =
        result.type === 'INTERCEPTION' || result.type === 'FUMBLE'
          ? 'rgba(239, 68, 68, 0.45)'
          : result.type === 'LASER_DESTROYED'
            ? 'rgba(255, 77, 46, 0.7)'
            : result.isTouchdown
              ? 'rgba(34, 197, 94, 0.65)'
              : 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, cy - bandH / 2);
      ctx.lineTo(this.cssWidth, cy - bandH / 2);
      ctx.moveTo(0, cy + bandH / 2);
      ctx.lineTo(this.cssWidth, cy + bandH / 2);
      ctx.stroke();

      const isLongLabel = result.label.length > 13;
      const titleSize = Math.max(
        isLongLabel ? 16 : 20,
        Math.min(Math.round(bandH * 0.22), Math.round(this.cssWidth * (isLongLabel ? 0.056 : 0.075)))
      );
      const scoreSize = Math.max(17, Math.min(Math.round(bandH * 0.18), Math.round(this.cssWidth * 0.054)));
      const subSize = Math.max(9, Math.min(13, Math.round(this.cssWidth * (isCompact ? 0.026 : 0.019))));

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // 1. Callouts (top row)
      if (result.type === 'COMPLETE' && result.callouts && result.callouts.length > 0) {
        ctx.font = `800 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = '#22c55e';
        ctx.fillText(result.callouts.join('  •  '), cx, cy - bandH * 0.39, maxTextW);
      }

      // 2. Headline
      ctx.font = `800 ${titleSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle =
        result.type === 'INTERCEPTION'
          ? '#ef4444'
          : result.type === 'LASER_DESTROYED'
            ? '#ff4d2e'
            : result.isTouchdown
              ? '#22c55e'
              : '#ffffff';
      ctx.fillText(result.label, cx, cy - bandH * 0.17, maxTextW);

      // 3. Points (Full Game shows yardage / football points instead of arcade score)
      let ptsText = '0';
      let ptsColor = 'rgba(255, 255, 255, 0.55)';
      if (state.mode === 'full') {
        if (result.fullHeadlineSub) {
          ptsText = result.fullHeadlineSub;
          ptsColor =
            result.type === 'INTERCEPTION' || result.type === 'SACK'
              ? '#ef4444'
              : result.isTouchdown || result.isTwoPtGood
                ? '#22c55e'
                : '#ffffff';
        } else if (result.type === 'COMPLETE' && result.breakdown) {
          const yds = Math.round(result.breakdown.yards);
          ptsText = result.isTouchdown ? '+6 PTS — TOUCHDOWN!' : `+${yds} YDS`;
          ptsColor = result.isTouchdown ? '#22c55e' : '#ffffff';
        } else {
          ptsText = result.clockNote || '';
          ptsColor =
            result.type === 'INTERCEPTION' || result.type === 'SACK'
              ? '#ef4444'
              : 'rgba(255, 255, 255, 0.72)';
        }
      } else if (result.points > 0) {
        ptsText = `+${result.points.toLocaleString()}`;
        ptsColor = result.isTouchdown ? '#22c55e' : '#ffffff';
      } else if (result.points < 0) {
        ptsText = result.points.toLocaleString();
        ptsColor = '#ef4444';
      }

      ctx.font = `700 ${scoreSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = ptsColor;
      ctx.fillText(ptsText, cx, cy + bandH * 0.06, maxTextW);

      // 4 & 5. Breakdown detail + Catch Placement Zone on separate rows
      if (result.type === 'COMPLETE' && result.breakdown) {
        const b = result.breakdown;
        const yacNote = b.yacYards >= 0.4 ? ` (+${b.yacYards.toFixed(1)} YAC)` : '';
        const typeTag = result.throwType ? `${result.throwType}  •  ` : '';
        let detail;
        if (state.mode === 'full') {
          const clkTag = result.clockNote ? `  •  ${result.clockNote}` : '';
          detail = `${typeTag}${b.yards.toFixed(1)} YDS${yacNote}${clkTag}`;
        } else {
          const bonusNote = b.topLineBonus ? ' (50YD MAX)' : '';
          const tdNote = b.tdBonus > 0 ? `  •  TD +${b.tdBonus.toLocaleString()}` : '';
          const windNote = b.windBonus > 0 ? `  •  WIND +${b.windBonus}` : '';
          const laserNote = b.superDefenderBonus > 0 ? `  •  LASER +${b.superDefenderBonus}` : '';
          detail = `${typeTag}${b.yards.toFixed(1)} YDS${yacNote}  •  DIST +${b.distancePoints}${bonusNote}  •  ACC +${b.accuracyPoints}${laserNote}${tdNote}${windNote}`;
        }
        ctx.font = `600 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
        ctx.fillText(detail, cx, cy + bandH * 0.21, maxTextW);

        if (result.placementZone) {
          ctx.font = `800 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.fillStyle = result.placementZone.color;
          ctx.fillText(result.placementZone.label, cx, cy + bandH * 0.31, maxTextW);
        }
      }

      if (result.clockNote && result.type !== 'COMPLETE' && state.mode !== 'full') {
        ctx.font = `700 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle =
          result.type === 'SACK' || result.endsDrillGame ? '#ef4444' : '#22c55e';
        ctx.fillText(result.clockNote, cx, cy + bandH * 0.25, maxTextW);
      }

      // 6. Action / Clock prompt (bottom row)
      const verb = isCompact ? 'TAP' : 'CLICK';
      let prompt = `${verb} FOR NEXT TURN`;
      if (state.mode === 'classic' && state.turn >= state.totalTurns) {
        prompt = `${verb} FOR FINAL SUMMARY`;
      } else if (state.mode === 'full') {
        if (result.fullPrompt) {
          prompt = `${result.fullPrompt} — ${verb} TO CONTINUE`;
        } else if (result.needsHurryUp) {
          prompt = `CLOCK PAUSED — ${verb} TO HURRY UP`;
        } else {
          prompt = `${verb} FOR NEXT PLAY`;
        }
      } else if (state.mode === 'drill') {
        if (result.endsDrillGame) {
          prompt = `${result.endsDrillGame} — ${verb} FOR SUMMARY`;
        } else if (state.drillClock <= 0) {
          prompt = `TIME EXPIRED — ${verb} FOR SUMMARY`;
        } else if (result.isTouchdown) {
          prompt = `TOUCHDOWN! ${verb} FOR NEXT DRIVE`;
        } else if (result.needsHurryUp) {
          prompt = `CLOCK PAUSED — ${verb} TO HURRY UP`;
        } else {
          prompt = `${verb} FOR NEXT PLAY`;
        }
      } else if (state.mode === 'practice') {
        prompt = `${verb} FOR NEXT REP`;
      }
      ctx.font = `700 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fillText(prompt, cx, cy + bandH * 0.42, maxTextW);

      ctx.restore();
    }

    _drawLaserRobot(ctx, robot) {
      const pos = this.worldToCanvas(robot.x, robot.y);
      const canvasAngle = -robot.angle;
      const rangePx = robot.range * this.scale;
      const rPx = Math.max(8, robot.radius * this.scale);

      ctx.save();

      // 1. 30-degree Laser Vision Cone (clipped to playable field bounds)
      const leftX = this.worldToCanvas(0, 0).x;
      const rightX = this.worldToCanvas(FIELD.WIDTH, 0).x;
      const topY = this.worldToCanvas(0, FIELD.VIEW_MAX_Y).y;
      const botY = this.worldToCanvas(0, FIELD.VIEW_MIN_Y).y;

      ctx.save();
      ctx.beginPath();
      ctx.rect(leftX, topY, rightX - leftX, botY - topY);
      ctx.clip();

      const grad = ctx.createRadialGradient(pos.x, pos.y, rPx * 0.5, pos.x, pos.y, rangePx * 0.72);
      const pulse = 0.14 + 0.04 * Math.sin(robot.scanPhase);
      grad.addColorStop(0, `rgba(255, 59, 48, ${pulse + 0.12})`);
      grad.addColorStop(0.55, `rgba(255, 59, 48, ${pulse})`);
      grad.addColorStop(1, 'rgba(255, 59, 48, 0.02)');

      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.arc(pos.x, pos.y, rangePx, canvasAngle - robot.halfFov, canvasAngle + robot.halfFov);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Crisp edge scanner beams
      ctx.strokeStyle = 'rgba(255, 82, 66, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(
        pos.x + Math.cos(canvasAngle - robot.halfFov) * rangePx,
        pos.y + Math.sin(canvasAngle - robot.halfFov) * rangePx
      );
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(
        pos.x + Math.cos(canvasAngle + robot.halfFov) * rangePx,
        pos.y + Math.sin(canvasAngle + robot.halfFov) * rangePx
      );
      ctx.stroke();
      ctx.restore();

      // 2. Sci-Fi Laser Robot Drone Icon (distinct metallic turret + antennae + glowing targeting lens)
      ctx.translate(pos.x, pos.y);
      ctx.rotate(canvasAngle);

      const s = rPx * 1.05;
      const pulseR = s * (1.28 + 0.08 * Math.sin(robot.scanPhase));

      // Subtle outer crimson energy halo
      ctx.strokeStyle = 'rgba(255, 59, 48, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      // Twin side robot antennae / stabilizer fins
      ctx.strokeStyle = '#a1a1aa';
      ctx.lineWidth = Math.max(1.5, s * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * 0.15, -s * 0.72);
      ctx.lineTo(-s * 0.45, -s * 1.25);
      ctx.moveTo(-s * 0.15, s * 0.72);
      ctx.lineTo(-s * 0.45, s * 1.25);
      ctx.stroke();

      // Glowing antenna tips
      ctx.fillStyle = '#ff4d2e';
      ctx.beginPath();
      ctx.arc(-s * 0.45, -s * 1.25, Math.max(1.8, s * 0.16), 0, Math.PI * 2);
      ctx.arc(-s * 0.45, s * 1.25, Math.max(1.8, s * 0.16), 0, Math.PI * 2);
      ctx.fill();

      // Forward laser cannon barrel
      ctx.fillStyle = '#52525b';
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 1.2;
      ctx.fillRect(s * 0.55, -s * 0.22, s * 0.65, s * 0.44);
      ctx.strokeRect(s * 0.55, -s * 0.22, s * 0.65, s * 0.44);

      // Metallic hexagonal turret chassis
      ctx.fillStyle = '#27272a';
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const hx = Math.cos(a) * s * 0.92;
        const hy = Math.sin(a) * s * 0.92;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner dark visor recess
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(s * 0.08, 0, s * 0.52, 0, Math.PI * 2);
      ctx.fill();

      // Glowing crimson targeting eye + white-hot core
      const eyeGrad = ctx.createRadialGradient(s * 0.18, 0, 0, s * 0.18, 0, s * 0.46);
      eyeGrad.addColorStop(0, '#ffffff');
      eyeGrad.addColorStop(0.4, '#ff3b30');
      eyeGrad.addColorStop(1, 'rgba(255, 59, 48, 0)');
      ctx.fillStyle = eyeGrad;
      ctx.beginPath();
      ctx.arc(s * 0.18, 0, s * 0.46, 0, Math.PI * 2);
      ctx.fill();

      // Laser muzzle tip glow
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.arc(s * 1.2, 0, Math.max(2, s * 0.18), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawLaserFx(ctx, fx) {
      const from = this.worldToCanvas(fx.fromX, fx.fromY);
      const to = this.worldToCanvas(fx.toX, fx.toY);

      ctx.save();

      // 1. High-energy Laser Beam (fades quickly after impact)
      if (fx.elapsed < fx.beamDuration) {
        const beamAlpha = Math.max(0, 1 - fx.elapsed / fx.beamDuration);
        ctx.lineCap = 'round';

        // Outer red glow
        ctx.strokeStyle = `rgba(255, 59, 48, ${0.55 * beamAlpha})`;
        ctx.lineWidth = 10 * beamAlpha + 2;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();

        // Mid orange-red beam
        ctx.strokeStyle = `rgba(255, 110, 64, ${0.9 * beamAlpha})`;
        ctx.lineWidth = 4.5 * beamAlpha + 1;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();

        // White-hot core
        ctx.strokeStyle = `rgba(255, 255, 255, ${beamAlpha})`;
        ctx.lineWidth = 2 * beamAlpha + 0.5;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }

      // 2. Explosion Flash + Expanding Shockwave Rings
      const t = Math.min(1, fx.elapsed / fx.explosionDuration);
      const inv = 1 - t;

      if (t < 0.35) {
        const flashAlpha = (1 - t / 0.35) * 0.95;
        const flashR = (1.2 + t * 5.0) * this.scale;
        const g = ctx.createRadialGradient(to.x, to.y, 0, to.x, to.y, flashR);
        g.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
        g.addColorStop(0.45, `rgba(253, 224, 71, ${flashAlpha * 0.85})`);
        g.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(to.x, to.y, flashR, 0, Math.PI * 2);
        ctx.fill();
      }

      const ringR = (0.6 + t * 5.8) * this.scale;
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.85 * inv})`;
      ctx.lineWidth = Math.max(1, 3.2 * inv);
      ctx.beginPath();
      ctx.arc(to.x, to.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // 3. Fiery Explosion Particles
      for (const p of fx.particles) {
        const pp = this.worldToCanvas(p.x, p.y);
        const pr = Math.max(1.2, p.size * this.scale * (0.35 + 0.65 * inv));
        ctx.globalAlpha = inv;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pr, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  global.QBRenderer = {
    FieldRenderer,
  };
})(window);
