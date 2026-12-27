(function (global) {
  'use strict';

  const { FIELD, GAME, BALL, DEFENSE, SUPER_DEFENDERS } = global.QBConfig;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  class Quarterback {
    constructor(spec) {
      this.id = spec.id;
      this.name = spec.name;
      this.x = spec.x;
      this.y = spec.y;
      this.radius = spec.radius || 0.9;
      this.throwSpeed = spec.throwSpeed;
    }
  }

  class Receiver {
    constructor(spec) {
      this.id = spec.id;
      this.role = spec.role || 'WR';
      this.name = spec.name;
      this.speed = spec.speed;
      this.agility = clamp(spec.agility, 0, 1);
      this.catch = clamp(spec.catch, 0, 1);
      this.radius = spec.radius || 0.85;
      this.coverage = 'none'; // 'none' | 'green' | 'yellow' | 'red'

      // Clamp route waypoints to inbound sidelines while allowing top-boundary overrun
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      this.route = spec.route.map((pt) => ({
        x: clamp(pt.x, minX, maxX),
        y: pt.y,
        pause: pt.pause || 0,
      }));

      this.maxRouteY = this.route.reduce((m, pt) => Math.max(m, pt.y), 0);
      this.isDeepRoute = this.maxRouteY >= DEFENSE.ZONE_SAFETY_DEEP_ROUTE_MIN_Y;

      this.reset();
    }

    reset() {
      this.x = this.route[0].x;
      this.y = this.route[0].y;
      this.segmentIndex = 0;
      this.finishedRoute = false;

      // Movement & agility turn-delay state
      this.dirX = 0;
      this.dirY = 1;
      this.turnTimer = 0;
      this.turnDuration = 0;
      this.turnMinSpeedFactor = 1;
      this.pauseTimer = 0;

      // Press / bump-and-run state
      this.pressOutcome = 'none'; // 'none' | 'jammed' | 'beat_press'
      this.jamTimer = 0;
      this.jamDuration = 0;

      // Per-throw catch resolution & ball-tracking state
      this.attemptedCatch = false;
      this.bestApproach = null;
      this.prevApproachMetric = Infinity;
      this.ballTrackTarget = null;
      this.isMoving = false;
      this.lastSpeedFactor = 0;
      this.isAdjustingOverlap = false;
      this.overlapDefender = null;

      // Dynamic coverage & post-route improvisation ("scramble drill") state
      this.liveCoverage = null;
      this.improvTarget = null;
      this.improvChecked = false;
      this.idleAtEndSec = 0;

      // Precompute segment lengths
      this.segmentLengths = [];
      this.totalRouteLength = 0;
      for (let i = 0; i < this.route.length - 1; i++) {
        const a = this.route[i];
        const b = this.route[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        this.segmentLengths.push(len);
        this.totalRouteLength += len;
      }
      this.distanceTraveled = 0;
      this.routeGhostDist = 0;
    }

    _applyTurnPenalty(angle, multiplier = 1.0) {
      const isPlannedRouteCut = multiplier <= 1.0;
      const minAngle = isPlannedRouteCut ? 0.2 : 0.05;
      if (angle > minAngle) {
        const sharpness = angle / (Math.PI / 2);
        // Receivers know their own planned route breaks ahead of time and snap into cuts quickly
        const baseDelayAt90 = isPlannedRouteCut ? 0.11 : 0.52;
        const speedDropCoeff = isPlannedRouteCut ? 0.22 : 0.62;
        const agilityFactor = 1.25 - this.agility * 0.75;

        const rawDuration = baseDelayAt90 * agilityFactor * sharpness * multiplier;
        this.turnDuration = isPlannedRouteCut ? Math.min(0.18, rawDuration) : rawDuration;
        this.turnTimer = this.turnDuration;
        this.turnMinSpeedFactor = clamp(
          1.0 - speedDropCoeff * sharpness * agilityFactor * multiplier,
          isPlannedRouteCut ? 0.68 : 0.04,
          0.95
        );
      }
    }

    isPointOnRemainingRoute(px, py, tolerance) {
      if (this.finishedRoute || this.segmentIndex >= this.route.length - 1) {
        return Math.hypot(px - this.x, py - this.y) <= tolerance;
      }

      const pts = [{ x: this.x, y: this.y }];
      for (let i = this.segmentIndex + 1; i < this.route.length; i++) {
        pts.push(this.route[i]);
      }

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const lenSq = vx * vx + vy * vy;
        const t =
          lenSq > 1e-6
            ? clamp(((px - a.x) * vx + (py - a.y) * vy) / lenSq, 0, 1)
            : 0;
        const cx = a.x + vx * t;
        const cy = a.y + vy * t;
        if (Math.hypot(px - cx, py - cy) <= tolerance) {
          return true;
        }
      }
      return false;
    }

    startBallTrack(targetX, targetY) {
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      const tx = clamp(targetX, minX, maxX);
      const ty = targetY;

      const dx = tx - this.x;
      const dy = ty - this.y;
      const dist = Math.hypot(dx, dy);
      let plantPause = 0;
      if (dist > 0.15) {
        const nx = dx / dist;
        const ny = dy / dist;
        const dot = clamp(this.dirX * nx + this.dirY * ny, -1, 1);
        const angle = Math.acos(dot);
        // Minimal turn (<= 45 deg): light over-the-shoulder tracking penalty (easy to slow down & adjust).
        // Sharp turn (> 45 deg) at full speed: heavy 3.5x adjustment penalty + brief braking plant.
        const isFullSpeed = this.isMoving && this.lastSpeedFactor >= 0.9;
        if (angle <= Math.PI / 4) {
          this._applyTurnPenalty(angle, 0.25);
        } else if (isFullSpeed) {
          this._applyTurnPenalty(angle, 3.5);
          plantPause = 0.18 * clamp(angle / (Math.PI / 2), 0.5, 1.5);
        } else {
          this._applyTurnPenalty(angle, 1.0);
        }
      }

      this.pauseTimer = plantPause;
      this.ballTrackTarget = { x: tx, y: ty };
    }

    isEligible(maxPlayableY = FIELD.PLAYABLE_DEPTH) {
      const inSidelines = this.x >= 0 && this.x <= FIELD.WIDTH;
      const underTopBoundary = this.y <= maxPlayableY;
      return inSidelines && underTopBoundary;
    }

    /**
     * Sample a point along the receiver's route at a given distance from the route start.
     */
    getPointAtDistance(targetDist) {
      const d = clamp(targetDist, 0, this.totalRouteLength);
      let acc = 0;
      for (let i = 0; i < this.segmentLengths.length; i++) {
        const segLen = this.segmentLengths[i];
        if (d <= acc + segLen || i === this.segmentLengths.length - 1) {
          const t = segLen > 1e-6 ? clamp((d - acc) / segLen, 0, 1) : 0;
          const a = this.route[i];
          const b = this.route[i + 1];
          return {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
          };
        }
        acc += segLen;
      }
      return { x: this.x, y: this.y };
    }

    startImprovisation(targetX, targetY) {
      const minX = FIELD.SIDELINE_INBOUND_PAD + 0.5;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD - 0.5;
      this.improvTarget = {
        x: clamp(targetX, minX, maxX),
        y: Math.max(1.5, targetY),
      };
      this.turnDuration = 0.16;
      this.turnTimer = 0.16;
      this.turnMinSpeedFactor = 0.45;
    }

    update(dt) {
      // Ball-tracking adjustment on deep passes (overrides normal route)
      if (this.ballTrackTarget) {
        this.routeGhostDist = Math.min(this.totalRouteLength, this.routeGhostDist + this.speed * dt);

        if (this.pauseTimer > 0) {
          this.pauseTimer = Math.max(0, this.pauseTimer - dt);
          this.isMoving = false;
          this.lastSpeedFactor = 0;
          return;
        }

        let speedFactor = 1.0;
        if (this.jamTimer > 0 && this.jamDuration > 0) {
          this.jamTimer = Math.max(0, this.jamTimer - dt);
          const jamProg = 1 - this.jamTimer / this.jamDuration;
          const jamEased = jamProg * jamProg;
          speedFactor *=
            DEFENSE.PRESS_JAM_SPEED_FACTOR +
            (1 - DEFENSE.PRESS_JAM_SPEED_FACTOR) * jamEased;
        }
        if (this.turnTimer > 0 && this.turnDuration > 0) {
          this.turnTimer = Math.max(0, this.turnTimer - dt);
          const progress = 1 - this.turnTimer / this.turnDuration;
          const eased = progress * progress * (3 - 2 * progress);
          speedFactor *=
            this.turnMinSpeedFactor + (1 - this.turnMinSpeedFactor) * eased;
        }

        const dx = this.ballTrackTarget.x - this.x;
        const dy = this.ballTrackTarget.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.12) {
          const nx = dx / dist;
          const ny = dy / dist;
          this.dirX = nx;
          this.dirY = ny;
          const step = Math.min(dist, this.speed * speedFactor * dt);
          this.x += nx * step;
          this.y += ny * step;
          this.isMoving = step > 1e-4;
          this.lastSpeedFactor = this.isMoving ? speedFactor : 0;
        } else {
          this.isMoving = false;
          this.lastSpeedFactor = 0;
        }

        const minX = FIELD.SIDELINE_INBOUND_PAD;
        const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
        this.x = clamp(this.x, minX, maxX);
        return;
      }

      if (this.finishedRoute || this.segmentIndex >= this.route.length - 1) {
        if (this.improvTarget) {
          const dx = this.improvTarget.x - this.x;
          const dy = this.improvTarget.y - this.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 0.2) {
            this.x = this.improvTarget.x;
            this.y = this.improvTarget.y;
            this.improvTarget = null;
            this.isMoving = false;
            this.lastSpeedFactor = 0;
            return;
          }
          let speedFactor = 0.92;
          if (this.turnTimer > 0 && this.turnDuration > 0) {
            this.turnTimer = Math.max(0, this.turnTimer - dt);
            const tProg = 1 - this.turnTimer / this.turnDuration;
            speedFactor *=
              this.turnMinSpeedFactor + (1 - this.turnMinSpeedFactor) * (tProg * tProg);
          }
          this.dirX = dx / dist;
          this.dirY = dy / dist;
          const step = Math.min(dist, this.speed * speedFactor * dt);
          this.x += this.dirX * step;
          this.y += this.dirY * step;
          this.x = clamp(this.x, FIELD.SIDELINE_INBOUND_PAD, FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD);
          this.isMoving = true;
          this.lastSpeedFactor = speedFactor;
          return;
        }
        this.idleAtEndSec += dt;
        this.isMoving = false;
        this.lastSpeedFactor = 0;
        return;
      }

      // Pause cleanly at waypoints that specify a pause (e.g., top of end-zone route)
      if (this.pauseTimer > 0) {
        this.pauseTimer = Math.max(0, this.pauseTimer - dt);
        this.isMoving = false;
        this.lastSpeedFactor = 0;
        return;
      }

      this.isMoving = true;

      // Calculate current speed factor from press jam and agility turn delay
      let speedFactor = 1.0;
      if (this.jamTimer > 0 && this.jamDuration > 0) {
        this.jamTimer = Math.max(0, this.jamTimer - dt);
        const jamProg = 1 - this.jamTimer / this.jamDuration;
        const jamEased = jamProg * jamProg;
        const jamFactor =
          DEFENSE.PRESS_JAM_SPEED_FACTOR +
          (1 - DEFENSE.PRESS_JAM_SPEED_FACTOR) * jamEased;
        speedFactor *= jamFactor;
      }
      if (this.turnTimer > 0 && this.turnDuration > 0) {
        this.turnTimer = Math.max(0, this.turnTimer - dt);
        const progress = 1 - this.turnTimer / this.turnDuration;
        const eased = progress * progress * (3 - 2 * progress);
        speedFactor *=
          this.turnMinSpeedFactor + (1 - this.turnMinSpeedFactor) * eased;
      }

      this.lastSpeedFactor = speedFactor;
      let remainingMove = this.speed * speedFactor * dt;

      while (remainingMove > 0 && this.segmentIndex < this.route.length - 1) {
        const target = this.route[this.segmentIndex + 1];
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= 1e-6) {
          this._advanceSegment();
          continue;
        }

        const nx = dx / dist;
        const ny = dy / dist;
        this.dirX = nx;
        this.dirY = ny;

        if (remainingMove >= dist) {
          this.x = target.x;
          this.y = target.y;
          this.distanceTraveled += dist;
          remainingMove -= dist;
          this._advanceSegment();
          if (this.pauseTimer > 0) {
            break;
          }
        } else {
          this.x += nx * remainingMove;
          this.y += ny * remainingMove;
          this.distanceTraveled += remainingMove;
          remainingMove = 0;
        }
      }

      // Enforce inbound sideline stop
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      if (this.x <= minX) {
        this.x = minX;
      } else if (this.x >= maxX) {
        this.x = maxX;
      }
      this.routeGhostDist = this.distanceTraveled;
    }

    _advanceSegment() {
      const prevIdx = this.segmentIndex;
      this.segmentIndex += 1;

      if (this.segmentIndex >= this.route.length - 1) {
        this.finishedRoute = true;
        return;
      }

      const p0 = this.route[prevIdx];
      const p1 = this.route[prevIdx + 1];
      const p2 = this.route[prevIdx + 2];

      if (p1.pause > 0) {
        this.pauseTimer = p1.pause;
      }

      const v1x = p1.x - p0.x;
      const v1y = p1.y - p0.y;
      const v2x = p2.x - p1.x;
      const v2y = p2.y - p1.y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);

      if (l1 > 1e-6 && l2 > 1e-6) {
        const dot = clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1);
        const angle = Math.acos(dot);
        this._applyTurnPenalty(angle);
      }
    }

    getRouteSplit() {
      const traversed = [];
      const remaining = [];

      const clampedSeg = Math.min(this.segmentIndex, this.route.length - 1);
      for (let i = 0; i <= clampedSeg; i++) {
        traversed.push(this.route[i]);
      }
      if (!this.finishedRoute) {
        traversed.push({ x: this.x, y: this.y });
        remaining.push({ x: this.x, y: this.y });
        for (let i = this.segmentIndex + 1; i < this.route.length; i++) {
          remaining.push(this.route[i]);
        }
      }

      return { traversed, remaining };
    }

    /**
     * Returns true if the receiver is actively making a cut (approaching a route break,
     * turning through a break, or just coming out of a break).
     */
    isMakingCut() {
      if (this.turnTimer > 0) return true;
      const MIN_CUT_ANGLE = 0.35; // ~20 degrees

      // Approaching an upcoming route break
      if (!this.finishedRoute && this.segmentIndex + 2 < this.route.length) {
        const p0 = this.route[this.segmentIndex];
        const p1 = this.route[this.segmentIndex + 1];
        const p2 = this.route[this.segmentIndex + 2];
        const v1x = p1.x - p0.x;
        const v1y = p1.y - p0.y;
        const v2x = p2.x - p1.x;
        const v2y = p2.y - p1.y;
        const l1 = Math.hypot(v1x, v1y);
        const l2 = Math.hypot(v2x, v2y);
        if (l1 > 1e-5 && l2 > 1e-5) {
          const angle = Math.acos(clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1));
          if (angle >= MIN_CUT_ANGLE) {
            const distToBreak = Math.hypot(p1.x - this.x, p1.y - this.y);
            if (distToBreak <= 4.0) return true;
          }
        }
      }

      // Just exited a route break
      if (this.segmentIndex > 0 && this.segmentIndex < this.route.length - 1) {
        const p0 = this.route[this.segmentIndex - 1];
        const p1 = this.route[this.segmentIndex];
        const p2 = this.route[this.segmentIndex + 1];
        const v1x = p1.x - p0.x;
        const v1y = p1.y - p0.y;
        const v2x = p2.x - p1.x;
        const v2y = p2.y - p1.y;
        const l1 = Math.hypot(v1x, v1y);
        const l2 = Math.hypot(v2x, v2y);
        if (l1 > 1e-5 && l2 > 1e-5) {
          const angle = Math.acos(clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1));
          if (angle >= MIN_CUT_ANGLE) {
            const distFromBreak = Math.hypot(this.x - p1.x, this.y - p1.y);
            if (distFromBreak <= 3.5) return true;
          }
        }
      }

      return false;
    }
  }

  class Defender {
    /**
     * @param {Object} opts
     * @param {string} opts.id
     * @param {Receiver|null} [opts.receiver] - Assigned receiver (null for free zone/blitzer)
     * @param {'zone_stay' | 'front' | 'back' | 'zone' | 'blitz'} opts.behavior
     * @param {'cb' | 'lb' | 'safety' | 'blitzer'} [opts.role]
     * @param {number} [opts.offsetYds] - Route offset (+front or -back)
     * @param {number} opts.startX
     * @param {number} opts.startY
     * @param {number} [opts.speed]
     * @param {number} [opts.zoneDropYds]
     * @param {number} [opts.zoneRadius]
     * @param {number} [opts.zoneShadowMaxSec]
     */
    constructor(opts) {
      this.id = opts.id;
      this.receiver = opts.receiver || null;
      this.behavior = opts.behavior;
      this.role = opts.role || (opts.behavior === 'blitz' ? 'blitzer' : 'cb');
      this.offsetYds = opts.offsetYds || 0;
      this.radius = DEFENSE.DEFENDER_RADIUS;

      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      this.startX = clamp(opts.startX, minX, maxX);
      this.startY = clamp(opts.startY, 1.5, FIELD.PLAYABLE_DEPTH - 1);

      this.x = this.startX;
      this.y = this.startY;
      this.speed =
        opts.speed ||
        (this.receiver
          ? Math.max(8.8, this.receiver.speed * 1.08)
          : this.role === 'lb' || this.role === 'blitzer'
            ? DEFENSE.ZONE_LB_SPEED
            : DEFENSE.ZONE_SAFETY_SPEED);

      // Gentle drift target for 'zone_stay' (green coverage defender who doesn't follow)
      const driftDirX = this.startX > FIELD.WIDTH / 2 ? -1 : 1;
      this.zoneTargetX = clamp(this.startX + driftDirX * 2.2, minX, maxX);
      this.zoneTargetY = clamp(this.startY + 2.5, 2.0, 10.0);

      // Dynamic zone coverage state (for leftover LBs & Safeties)
      const defaultDrop =
        this.role === 'lb' ? DEFENSE.ZONE_LB_DROP_YDS : DEFENSE.ZONE_SAFETY_DROP_YDS;
      this.zoneDropYds = opts.zoneDropYds ?? defaultDrop;
      this.zoneRadius =
        opts.zoneRadius ??
        (this.role === 'lb' ? DEFENSE.ZONE_LB_RADIUS : DEFENSE.ZONE_SAFETY_RADIUS);
      this.zoneShadowMaxSec =
        opts.zoneShadowMaxSec ??
        (this.role === 'lb'
          ? DEFENSE.ZONE_LB_SHADOW_MAX_SEC
          : DEFENSE.ZONE_SAFETY_SHADOW_MAX_SEC);
      this.zoneAnchorX = this.startX;
      this.zoneAnchorY = clamp(
        this.startY + this.zoneDropYds,
        2.5,
        FIELD.PLAYABLE_DEPTH - 1.5
      );
      this.zonePhase = 'drop'; // 'drop' | 'cover' | 'return' | 'chase_ball'
      this.zoneTargetWr = null;
      this.zoneShadowTimer = 0;
      this.zoneCooldownWrId = null;
      this.zoneCooldownTimer = 0;
      this.zoneBallReactTimer = 0;

      // Safety adaptive AI mindset:
      // - 'deep': prioritize trailing receivers running deep routes
      // - 'jump_short': baited by short-pass streak to jump underneath routes
      // - 'run_box': plays shallower for run support, then reacts late to chase deep on pass
      // - 'corner_blitz_help': rotates over late on a corner blitz to cover the open short WR
      this.safetyMode = opts.safetyMode || 'deep';
      this.safetySide = opts.safetySide || 'mid'; // 'left' | 'right' | 'mid'
      this.blitzHelpWr = opts.blitzHelpWr || null;
      this.blitzHelpDelay = opts.blitzHelpDelay || 0;
      this.boxReactTimer =
        this.role === 'safety' && this.safetyMode === 'run_box'
          ? DEFENSE.ZONE_SAFETY_BOX_REACT_DELAY
          : 0;
      this.zoneDeepTrailActive = false;

      // Blitzer state (timed to reach QB as blitz timer expires)
      this.blitzTargetX = FIELD.WIDTH / 2;
      this.blitzTargetY = -5.5;
      this.blitzSpeed = 6.0;
      this.blitzActive = false;

      // Front-defender post-throw reaction state (difficulty-scaled delay)
      this.frontReactTimer = 0;
      this.frontReactActive = false;

      // Front-defender trajectory guessing & cut-reaction state (no omniscient route knowledge)
      this.anticipationChance = clamp(opts.anticipationChance ?? 0.12, 0, 1);
      this.cutReactBaseSec = opts.cutReactBaseSec ?? 0.28;
      this.frontEstDirX = 0;
      this.frontEstDirY = 1;
      this.frontInitialized = false;
      this.frontLastWrSeg = 0;
      this.frontCutReactTimer = 0;
      this.frontRecoverTimer = 0;
      this._frontSawStop = false;
      this.frontGuessedRight = false;
      this._frontBreakRolls = {};

      // Per-throw play & ball-tracking state
      this.attemptedPlay = false;
      this.bestApproach = null;
      this.prevApproachMetric = Infinity;
      this.ballTrackTarget = null;
      this.isMoving = false;
      this.dirX = 0;
      this.dirY = 1;
      this.turnTimer = 0;
      this.turnDuration = 0;
      this.turnMinSpeedFactor = 1;

      // Pump-fake hesitation freeze & recovery state
      this.freezeTimer = 0;
      this.pumpBiteRecoveryPending = false;
      this.pumpRecoveryTimer = 0;
    }

    applyPumpFakeBite() {
      this.freezeTimer = GAME.PUMP_FAKE_FREEZE_SEC;
      this.pumpBiteRecoveryPending = true;
      this.pumpRecoveryTimer = GAME.PUMP_FAKE_RECOVERY_CAP_SEC;
      this.frontGuessedRight = false;
    }

    initBlitz(qb, sackDuration) {
      if (this.behavior !== 'blitz' || !qb) return;
      this.blitzTargetX = qb.x;
      this.blitzTargetY = qb.y;
      const dx = qb.x - this.x;
      const dy = qb.y - this.y;
      const contactDist = Math.max(0, Math.hypot(dx, dy) - (qb.radius + this.radius * 0.35));
      const dur = Math.max(0.25, sackDuration);
      this.blitzSpeed = Math.max(2.5, contactDist / dur);
      this.blitzActive = true;
    }

    startFrontThrowReaction(delaySec) {
      if (this.behavior !== 'front' || !this.receiver) return;
      this.frontReactTimer = Math.max(0, delaySec);
      this.frontReactActive = false;
    }

    _isFacingAwayFromBall(targetX, targetY) {
      // Running downfield (+Y, back turned to QB) and NOT moving toward the ball's target
      if (!this.isMoving || this.dirY <= 0.35) return false;
      const dx = targetX - this.x;
      const dy = targetY - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 0.2) return false;
      const dot = (this.dirX * dx + this.dirY * dy) / dist;
      return dot < 0.35;
    }

    resetThrowState(targetX = null, targetY = null) {
      this.attemptedPlay = false;
      this.bestApproach = null;
      this.prevApproachMetric = Infinity;
      this.ballTrackTarget = null;
      this.ballTrackReactTimer = 0;
      this.ballTrackTurnApplied = false;
      if (this.pumpRecoveryTimer <= 0) {
        this.turnTimer = 0;
        this.turnDuration = 0;
        this.turnMinSpeedFactor = 1;
      }
      this.frontReactTimer = 0;
      this.frontReactActive = false;
      let reactDelay = DEFENSE.ZONE_BALL_CHASE_DELAY;
      if (this.role === 'safety') {
        reactDelay += DEFENSE.SAFETY_BALL_REACT_PENALTY;
      }
      if (
        Number.isFinite(targetX) &&
        Number.isFinite(targetY) &&
        this._isFacingAwayFromBall(targetX, targetY)
      ) {
        reactDelay += DEFENSE.FACING_AWAY_REACT_PENALTY;
      }
      this.zoneBallReactTimer = reactDelay;
    }

    _applyTurnPenaltyToPoint(tx, ty) {
      const dx = tx - this.x;
      const dy = ty - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.15) {
        const nx = dx / dist;
        const ny = dy / dist;
        const dot = clamp(this.dirX * nx + this.dirY * ny, -1, 1);
        const angle = Math.acos(dot);
        if (angle > 0.05) {
          const sharpness = angle / (Math.PI / 2);
          const baseDelayAt90 = 0.52;
          const agilityFactor = 1.25 - 0.78 * 0.75;
          this.turnDuration = baseDelayAt90 * agilityFactor * sharpness;
          this.turnTimer = this.turnDuration;
          this.turnMinSpeedFactor = clamp(1.0 - 0.62 * sharpness * agilityFactor, 0.2, 0.92);
        }
      }
    }

    startBallTrack(targetX, targetY) {
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      const tx = clamp(targetX, minX, maxX);
      const ty = targetY;

      let reactDelay = 0;
      if (this.role === 'safety') {
        reactDelay += DEFENSE.SAFETY_BALL_REACT_PENALTY;
      }
      if (this._isFacingAwayFromBall(tx, ty)) {
        reactDelay += DEFENSE.FACING_AWAY_REACT_PENALTY;
      }
      this.ballTrackReactTimer = reactDelay;
      this.ballTrackTurnApplied = reactDelay <= 0;
      if (this.ballTrackTurnApplied) {
        this._applyTurnPenaltyToPoint(tx, ty);
      }
      this.ballTrackTarget = { x: tx, y: ty };
    }

    isEligible(maxPlayableY = FIELD.PLAYABLE_DEPTH) {
      if (this.behavior === 'blitz') return false;
      return (
        this.x >= 0 &&
        this.x <= FIELD.WIDTH &&
        this.y <= maxPlayableY
      );
    }

    _stepTurnSpeedFactor(dt) {
      if (this.turnTimer > 0 && this.turnDuration > 0) {
        this.turnTimer = Math.max(0, this.turnTimer - dt);
        const progress = 1 - this.turnTimer / this.turnDuration;
        const eased = progress * progress * (3 - 2 * progress);
        return this.turnMinSpeedFactor + (1 - this.turnMinSpeedFactor) * eased;
      }
      return 1.0;
    }

    _moveToward(tx, ty, speed, dt, clampX = true) {
      const dx = tx - this.x;
      const dy = ty - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.08) {
        this.dirX = dx / dist;
        this.dirY = dy / dist;
        const step = Math.min(dist, speed * dt);
        this.x += this.dirX * step;
        this.y += this.dirY * step;
        this.isMoving = step > 1e-4;
      } else {
        this.isMoving = false;
      }
      if (clampX) {
        this.x = clamp(
          this.x,
          FIELD.SIDELINE_INBOUND_PAD,
          FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD
        );
      }
    }

    _updateZone(dt, context) {
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      const playableTopY = (context && context.playableTopY) || FIELD.PLAYABLE_DEPTH;
      const anchorY = Math.min(this.zoneAnchorY, playableTopY - 1.5);
      const ball = context && context.ball;
      const receivers = (context && context.receivers) || [];

      if (this.zoneCooldownTimer > 0) {
        this.zoneCooldownTimer = Math.max(0, this.zoneCooldownTimer - dt);
        if (this.zoneCooldownTimer <= 0) {
          this.zoneCooldownWrId = null;
        }
      }

      // When ball is thrown, chase toward where the ball is going
      if (ball) {
        if (this.zoneBallReactTimer > 0) {
          this.zoneBallReactTimer = Math.max(0, this.zoneBallReactTimer - dt);
        } else {
          const pred = ball.getPredictedLandingPoint();
          const tx = clamp(pred.x, minX, maxX);
          const ty = clamp(pred.y, 0.5, playableTopY);
          if (this.zonePhase !== 'chase_ball') {
            this.zonePhase = 'chase_ball';
            this._applyTurnPenaltyToPoint(tx, ty);
          }
          const speedFactor = this._stepTurnSpeedFactor(dt);
          const chaseMult =
            this.pumpRecoveryTimer > 0 ? 1.0 : DEFENSE.ZONE_BALL_CHASE_SPEED_MULT;
          this._moveToward(tx, ty, this.speed * chaseMult * speedFactor, dt);
          return;
        }
      }

      // Check if currently shadowing a receiver in our zone
      if (this.zonePhase === 'cover' && this.zoneTargetWr) {
        this.zoneShadowTimer += dt;
        const wr = this.zoneTargetWr;
        const wrDistFromAnchor = Math.hypot(wr.x - this.zoneAnchorX, wr.y - anchorY);
        const maxShadowSec = this.zoneDeepTrailActive
          ? DEFENSE.ZONE_SAFETY_DEEP_SHADOW_MAX_SEC
          : this.zoneShadowMaxSec;
        const maxRange = this.zoneDeepTrailActive
          ? this.zoneRadius * 2.1
          : this.zoneRadius * 1.25;
        const expired =
          this.zoneShadowTimer >= maxShadowSec ||
          (!this.zoneDeepTrailActive && wrDistFromAnchor > maxRange) ||
          !wr.isEligible(playableTopY);

        if (expired) {
          this.zoneCooldownWrId = wr.id;
          this.zoneCooldownTimer = 1.2;
          this.zoneTargetWr = null;
          this.zoneShadowTimer = 0;
          this.zoneDeepTrailActive = false;
          this.zonePhase = 'return';
        } else {
          const speedFactor = this._stepTurnSpeedFactor(dt);
          const cushionY =
            this.role === 'safety'
              ? this.zoneDeepTrailActive
                ? DEFENSE.ZONE_SAFETY_DEEP_CUSHION_Y
                : 1.4
              : 0.7;
          const tx = clamp(wr.x, minX, maxX);
          const ty = clamp(wr.y + cushionY, 1.5, playableTopY - 0.5);
          const trailMult =
            this.pumpRecoveryTimer > 0 ? 1.0 : this.zoneDeepTrailActive ? 1.04 : 1.0;
          this._moveToward(tx, ty, this.speed * trailMult * speedFactor, dt);
          return;
        }
      }

      // Safety-specific adaptive reads:
      // 0) 'corner_blitz_help': rotate over late on a corner blitz to take away the open short receiver
      if (this.role === 'safety' && this.safetyMode === 'corner_blitz_help' && this.blitzHelpWr) {
        const wr = this.blitzHelpWr;
        if (wr.isEligible(playableTopY)) {
          if (this.blitzHelpDelay > 0) {
            this.blitzHelpDelay = Math.max(0, this.blitzHelpDelay - dt);
            // Subtle early drift toward the blitz side before fully breaking late
            const driftX = clamp(this.startX + (wr.x - this.startX) * 0.25, minX, maxX);
            const driftY = Math.max(6.0, this.startY - 1.5);
            this._moveToward(driftX, driftY, this.speed * 0.45, dt);
            return;
          }
          // Break late toward the open receiver to contest the quick short pass
          this.zoneTargetWr = wr;
          this.zoneShadowTimer = 0;
          this.zoneDeepTrailActive = true;
          this.zonePhase = 'cover';
          this._applyTurnPenaltyToPoint(wr.x, wr.y + 0.6);
          const speedFactor = this._stepTurnSpeedFactor(dt);
          this._moveToward(
            clamp(wr.x, minX, maxX),
            clamp(wr.y + 0.6, 1.5, playableTopY - 0.5),
            this.speed * 1.08 * speedFactor,
            dt
          );
          return;
        }
      }

      // 1) 'run_box': play shallow for run key first, then react late and sprint to chase a deep receiver
      if (this.role === 'safety' && this.safetyMode === 'run_box') {
        if (this.boxReactTimer > 0) {
          this.boxReactTimer = Math.max(0, this.boxReactTimer - dt);
          // Creep slightly toward LOS / box while reading RPO mesh
          this._moveToward(this.startX, Math.max(4.5, this.startY - 1.2), this.speed * 0.42, dt);
          return;
        }
        // Now recognized pass — turn and chase the deepest threat on our side!
        let deepWr = null;
        let bestScore = Infinity;
        for (const wr of receivers) {
          if (!wr.isEligible(playableTopY) || wr.id === this.zoneCooldownWrId) continue;
          if (!wr.isDeepRoute && wr.y < 10) continue;
          const sidePenalty =
            this.safetySide === 'left' && wr.x > FIELD.WIDTH * 0.62
              ? 14
              : this.safetySide === 'right' && wr.x < FIELD.WIDTH * 0.38
              ? 14
              : 0;
          const score = Math.hypot(wr.x - this.x, wr.y - this.y) + sidePenalty - wr.y * 0.45;
          if (score < bestScore) {
            bestScore = score;
            deepWr = wr;
          }
        }
        if (deepWr) {
          this.zoneTargetWr = deepWr;
          this.zoneShadowTimer = 0;
          this.zoneDeepTrailActive = true;
          this.zonePhase = 'cover';
          this._applyTurnPenaltyToPoint(deepWr.x, deepWr.y + 2.0);
          const speedFactor = this._stepTurnSpeedFactor(dt);
          this._moveToward(
            clamp(deepWr.x, minX, maxX),
            clamp(deepWr.y + DEFENSE.ZONE_SAFETY_DEEP_CUSHION_Y, 1.5, playableTopY - 0.5),
            this.speed * 1.04 * speedFactor,
            dt
          );
          return;
        }
      }

      // 2) 'jump_short': baited by consecutive short passes -> look to cut off a shorter route
      if (this.role === 'safety' && this.safetyMode === 'jump_short') {
        let shortWr = null;
        let bestDist = this.zoneRadius * 1.35;
        for (const wr of receivers) {
          if (!wr.isEligible(playableTopY) || wr.id === this.zoneCooldownWrId) continue;
          if (wr.isDeepRoute && wr.y > 13.5) continue;
          if (wr.y < 3.0) continue;
          const d = Math.hypot(wr.x - this.x, wr.y - Math.min(11.0, this.startY));
          if (d < bestDist) {
            bestDist = d;
            shortWr = wr;
          }
        }
        if (shortWr) {
          this.zoneTargetWr = shortWr;
          this.zoneShadowTimer = 0;
          this.zoneDeepTrailActive = false;
          this.zonePhase = 'cover';
          this._applyTurnPenaltyToPoint(shortWr.x, shortWr.y);
          const speedFactor = this._stepTurnSpeedFactor(dt);
          this._moveToward(
            clamp(shortWr.x, minX, maxX),
            clamp(shortWr.y + 0.8, 1.5, playableTopY - 0.5),
            this.speed * speedFactor,
            dt
          );
          return;
        }
      }

      // 3) Default Safety ('deep'): proactively trail deeper routes to prevent big plays
      if (this.role === 'safety' && this.safetyMode === 'deep') {
        let deepWr = null;
        let bestMetric = Infinity;
        for (const wr of receivers) {
          if (!wr.isEligible(playableTopY) || wr.id === this.zoneCooldownWrId) continue;
          if (!wr.isDeepRoute || wr.y < 5.5) continue;
          // Respect half-field responsibility when 2 safeties are deep
          if (this.safetySide === 'left' && wr.x > FIELD.WIDTH * 0.62) continue;
          if (this.safetySide === 'right' && wr.x < FIELD.WIDTH * 0.38) continue;
          const dx = Math.abs(wr.x - this.zoneAnchorX);
          if (dx > this.zoneRadius * 1.65) continue;
          // Prioritize receivers climbing deepest and closest horizontally
          const metric = dx * 0.9 - wr.y * 0.65;
          if (metric < bestMetric) {
            bestMetric = metric;
            deepWr = wr;
          }
        }
        if (deepWr) {
          this.zoneTargetWr = deepWr;
          this.zoneShadowTimer = 0;
          this.zoneDeepTrailActive = true;
          this.zonePhase = 'cover';
          this._applyTurnPenaltyToPoint(deepWr.x, deepWr.y + DEFENSE.ZONE_SAFETY_DEEP_CUSHION_Y);
          const speedFactor = this._stepTurnSpeedFactor(dt);
          this._moveToward(
            clamp(deepWr.x, minX, maxX),
            clamp(deepWr.y + DEFENSE.ZONE_SAFETY_DEEP_CUSHION_Y, 1.5, playableTopY - 0.5),
            this.speed * 1.04 * speedFactor,
            dt
          );
          return;
        }
      }

      // Scan for any eligible receiver entering this defender's zone
      let bestWr = null;
      let bestDist = this.zoneRadius;
      for (const wr of receivers) {
        if (!wr.isEligible(playableTopY)) continue;
        if (wr.id === this.zoneCooldownWrId) continue;
        const dAnchor = Math.hypot(wr.x - this.zoneAnchorX, wr.y - anchorY);
        if (dAnchor < bestDist) {
          bestDist = dAnchor;
          bestWr = wr;
        }
      }

      if (bestWr) {
        this.zoneTargetWr = bestWr;
        this.zoneShadowTimer = 0;
        this.zoneDeepTrailActive = this.role === 'safety' && bestWr.isDeepRoute;
        this.zonePhase = 'cover';
        this._applyTurnPenaltyToPoint(bestWr.x, bestWr.y);
        const speedFactor = this._stepTurnSpeedFactor(dt);
        this._moveToward(bestWr.x, clamp(bestWr.y + 0.8, 1.5, playableTopY - 0.5), this.speed * speedFactor, dt);
        return;
      }

      // Otherwise drop back / return to zone anchor
      const dropSpeed =
        this.zonePhase === 'drop'
          ? this.speed * 0.65
          : this.speed * DEFENSE.ZONE_RETURN_SPEED_MULT;
      this._moveToward(this.zoneAnchorX, anchorY, dropSpeed, dt);
    }

    updateRunPursuit(dt, rb, playableTopY = FIELD.PLAYABLE_DEPTH) {
      if (this.freezeTimer > 0) {
        this.freezeTimer = Math.max(0, this.freezeTimer - dt);
        this.isMoving = false;
        if (this.freezeTimer <= 0 && this.pumpBiteRecoveryPending) {
          this.pumpBiteRecoveryPending = false;
          this.turnDuration = GAME.PUMP_FAKE_TURN_PENALTY_SEC;
          this.turnTimer = GAME.PUMP_FAKE_TURN_PENALTY_SEC;
          this.turnMinSpeedFactor = GAME.PUMP_FAKE_TURN_MIN_SPEED;
        }
        return;
      }
      if (this.pumpRecoveryTimer > 0) {
        this.pumpRecoveryTimer = Math.max(0, this.pumpRecoveryTimer - dt);
      }
      if (!rb) return;
      const dist = Math.hypot(rb.x - this.x, rb.y - this.y);
      // Pursuit angle: lead the RB slightly based on distance and RB velocity
      const leadSec = clamp(dist / Math.max(6.0, this.speed * 1.4), 0, 0.55);
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      const tx = clamp(rb.x + (rb.vx || 0) * leadSec, minX, maxX);
      const ty = clamp(rb.y + (rb.vy || 0) * leadSec, -8, playableTopY);

      // Box safeties & LBs fire downhill quickly; CBs react slightly slower in run support
      let pursuitMult = 0.92;
      if (this.behavior === 'blitz') pursuitMult = 0.96;
      else if (this.role === 'lb') pursuitMult = 0.96;
      else if (this.role === 'safety') {
        pursuitMult = this.safetyMode === 'run_box' ? 1.02 : 0.95;
      } else if (this.role === 'cb') {
        pursuitMult = 0.88;
      }
      const speedFactor = this._stepTurnSpeedFactor(dt);
      this._moveToward(tx, ty, this.speed * pursuitMult * speedFactor, dt);
    }

    update(dt, context = null) {
      if (this.freezeTimer > 0) {
        this.freezeTimer = Math.max(0, this.freezeTimer - dt);
        this.isMoving = false;
        if (this.freezeTimer <= 0 && this.pumpBiteRecoveryPending) {
          this.pumpBiteRecoveryPending = false;
          this.turnDuration = GAME.PUMP_FAKE_TURN_PENALTY_SEC;
          this.turnTimer = GAME.PUMP_FAKE_TURN_PENALTY_SEC;
          this.turnMinSpeedFactor = GAME.PUMP_FAKE_TURN_MIN_SPEED;
          if (this.behavior === 'front' && this.receiver) {
            this.frontEstDirX = this.receiver.dirX;
            this.frontEstDirY = this.receiver.dirY;
          }
        }
        return;
      }
      if (this.pumpRecoveryTimer > 0) {
        this.pumpRecoveryTimer = Math.max(0, this.pumpRecoveryTimer - dt);
      }

      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;

      // Blitzer rushes straight toward the QB timed to the blitz sack clock
      if (this.behavior === 'blitz') {
        if (context && context.ball) {
          // Ball is already out; pull up near the pocket
          this.isMoving = false;
          return;
        }
        const qb = context && context.qb;
        const tx = qb ? qb.x : this.blitzTargetX;
        const ty = qb ? qb.y : this.blitzTargetY;
        const stopRadius = qb ? qb.radius + this.radius * 0.35 : 1.1;
        const dx = tx - this.x;
        const dy = ty - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist > stopRadius) {
          this.dirX = dx / dist;
          this.dirY = dy / dist;
          const step = Math.min(dist - stopRadius, this.blitzSpeed * dt);
          this.x += this.dirX * step;
          this.y += this.dirY * step;
          this.isMoving = step > 1e-4;
        } else {
          this.isMoving = false;
        }
        return;
      }

      // Dynamic zone linebacker / safety
      if (this.behavior === 'zone') {
        this._updateZone(dt, context);
        return;
      }

      if (this.ballTrackTarget) {
        if (this.ballTrackReactTimer > 0) {
          this.ballTrackReactTimer = Math.max(0, this.ballTrackReactTimer - dt);
        } else {
          if (!this.ballTrackTurnApplied) {
            this.ballTrackTurnApplied = true;
            this._applyTurnPenaltyToPoint(this.ballTrackTarget.x, this.ballTrackTarget.y);
          }
          const speedFactor = this._stepTurnSpeedFactor(dt);
          const dx = this.ballTrackTarget.x - this.x;
          const dy = this.ballTrackTarget.y - this.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.12) {
            const nx = dx / dist;
            const ny = dy / dist;
            this.dirX = nx;
            this.dirY = ny;
            const step = Math.min(dist, this.speed * speedFactor * dt);
            this.x += nx * step;
            this.y += ny * step;
            this.isMoving = step > 1e-4;
          } else {
            this.isMoving = false;
          }
          this.x = clamp(this.x, minX, maxX);
          return;
        }
      }

      if (this.behavior === 'zone_stay') {
        // Defender starts near the receiver pre-snap but drifts into a flat/shallow zone
        // instead of following the receiver downfield.
        const dx = this.zoneTargetX - this.x;
        const dy = this.zoneTargetY - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.05) {
          const step = Math.min(dist, 1.8 * dt);
          this.x += (dx / dist) * step;
          this.y += (dy / dist) * step;
          this.isMoving = true;
        } else {
          this.isMoving = false;
        }
        return;
      }

      const wr = this.receiver;
      if (!wr) return;

      // Front defender post-throw reaction: after difficulty delay, stop running ahead and work back to WR
      if (this.behavior === 'front' && context && context.ball) {
        if (!this.frontReactActive && this.frontReactTimer > 0) {
          this.frontReactTimer = Math.max(0, this.frontReactTimer - dt);
          if (this.frontReactTimer <= 0) {
            this.frontReactActive = true;
            this._applyTurnPenaltyToPoint(wr.x, wr.y);
          }
        }
        if (this.frontReactActive) {
          const speedFactor = this._stepTurnSpeedFactor(dt);
          this._moveToward(wr.x, wr.y, this.speed * speedFactor, dt);
          return;
        }
      }

      const wrRouteDist = wr.routeGhostDist;
      let targetPt;

      if (this.behavior === 'front') {
        if (!this.frontInitialized) {
          this.frontEstDirX = wr.dirX;
          this.frontEstDirY = wr.dirY;
          this.frontLastWrSeg = wr.segmentIndex;
          this.frontInitialized = true;
        }

        // Pre-break anticipation check: as the receiver nears a route break, the defender rolls once
        // for that break based on play-calling tendencies. Only if they guess RIGHT can they stay
        // ahead of the cut; otherwise they have no idea it's coming and overshoot on the old trajectory.
        const segIdx = wr.segmentIndex;
        let anticipatedTarget = null;
        if (!wr.finishedRoute && segIdx + 2 < wr.route.length) {
          const pBreak = wr.route[segIdx + 1];
          const distToBreak = Math.hypot(pBreak.x - wr.x, pBreak.y - wr.y);
          if (distToBreak <= this.offsetYds + 0.6) {
            if (this._frontBreakRolls[segIdx] === undefined) {
              this._frontBreakRolls[segIdx] = Math.random() < this.anticipationChance;
            }
            if (this._frontBreakRolls[segIdx]) {
              this.frontGuessedRight = true;
              const targetDist = Math.min(wr.totalRouteLength, wrRouteDist + this.offsetYds);
              anticipatedTarget = wr.getPointAtDistance(targetDist);
              const pNext = wr.route[segIdx + 2];
              const ndx = pNext.x - pBreak.x;
              const ndy = pNext.y - pBreak.y;
              const nlen = Math.hypot(ndx, ndy);
              if (nlen > 1e-5) {
                this.frontEstDirX = ndx / nlen;
                this.frontEstDirY = ndy / nlen;
              }
            }
          }
        }

        // Detect receiver cut (route break / direction change) or sudden stop on a curl/hitch
        if (this.frontCutReactTimer <= 0 && !anticipatedTarget) {
          if (wr.finishedRoute && !this._frontSawStop) {
            this._frontSawStop = true;
            if (Math.random() >= this.anticipationChance) {
              this.frontGuessedRight = false;
              this.frontCutReactTimer = this.cutReactBaseSec * 0.75;
              this.frontRecoverTimer = 0.65;
            } else {
              this.frontGuessedRight = true;
            }
          } else if (!wr.finishedRoute && wr.isMoving) {
            const dot = clamp(
              this.frontEstDirX * wr.dirX + this.frontEstDirY * wr.dirY,
              -1,
              1
            );
            const cutAngle = Math.acos(dot);
            const segChanged = wr.segmentIndex !== this.frontLastWrSeg;

            if (cutAngle > 0.25) {
              const prevSeg = Math.max(0, wr.segmentIndex - 1);
              const alreadyGuessed = this._frontBreakRolls[prevSeg] === true;
              this.frontLastWrSeg = wr.segmentIndex;

              if (alreadyGuessed) {
                // Already anticipated this break — stay right in front of the receiver
                this.frontEstDirX = wr.dirX;
                this.frontEstDirY = wr.dirY;
              } else {
                // Caught off-guard by the cut: keep drifting on old trajectory briefly before correcting
                this.frontGuessedRight = false;
                const sharpness = clamp(cutAngle / (Math.PI / 2), 0.55, 1.45);
                this.frontCutReactTimer = this.cutReactBaseSec * sharpness;
                this.frontRecoverTimer = 0.9;
              }
            } else {
              if (segChanged) this.frontLastWrSeg = wr.segmentIndex;
              // Smoothly track minor heading alignment without cheating future turns
              this.frontEstDirX = wr.dirX;
              this.frontEstDirY = wr.dirY;
            }
          }
        }

        // While still reacting to the cut, defender carries momentum along the OLD guessed trajectory
        if (this.frontCutReactTimer > 0) {
          this.frontCutReactTimer = Math.max(0, this.frontCutReactTimer - dt);
          const driftSpeed = this.speed * 0.95;
          this.dirX = this.frontEstDirX;
          this.dirY = this.frontEstDirY;
          this.x = clamp(this.x + this.frontEstDirX * driftSpeed * dt, minX, maxX);
          this.y = clamp(this.y + this.frontEstDirY * driftSpeed * dt, 0.5, FIELD.PLAYABLE_DEPTH + 2);
          this.isMoving = true;

          if (this.frontCutReactTimer <= 0) {
            // Now recognize the cut — plant & flip hips toward the WR's new projected spot
            this.frontEstDirX = wr.dirX;
            this.frontEstDirY = wr.dirY;
            const recTx = clamp(wr.x + this.frontEstDirX * this.offsetYds, minX, maxX);
            const recTy = clamp(wr.y + this.frontEstDirY * this.offsetYds, 0.5, FIELD.PLAYABLE_DEPTH + 2);
            this._applyTurnPenaltyToPoint(recTx, recTy);
          }
          return;
        }

        if (this.frontRecoverTimer > 0) {
          this.frontRecoverTimer = Math.max(0, this.frontRecoverTimer - dt);
        }

        // Guess ahead based ONLY on receiver's current position & perceived trajectory
        // (unless the defender guessed right on this break based on play-calling tendencies)
        targetPt = anticipatedTarget
          ? {
              x: clamp(anticipatedTarget.x, minX, maxX),
              y: clamp(anticipatedTarget.y, 0.5, FIELD.PLAYABLE_DEPTH + 2),
            }
          : {
              x: clamp(wr.x + this.frontEstDirX * this.offsetYds, minX, maxX),
              y: clamp(wr.y + this.frontEstDirY * this.offsetYds, 0.5, FIELD.PLAYABLE_DEPTH + 2),
            };

        const fdx = targetPt.x - this.x;
        const fdy = targetPt.y - this.y;
        const fdist = Math.hypot(fdx, fdy);
        const speedFactor = this._stepTurnSpeedFactor(dt);
        if (fdist > 0.04) {
          this.dirX = fdx / fdist;
          this.dirY = fdy / fdist;
          const moveSpeed = this.speed * speedFactor;
          const step = Math.min(fdist, moveSpeed * dt);
          this.x += this.dirX * step;
          this.y += this.dirY * step;
          this.isMoving = step > 1e-4;
        } else {
          this.isMoving = false;
        }
        this.x = clamp(this.x, minX, maxX);
        return;
      } else {
        // 'back' — trails behind the receiver along the route
        const targetDist = Math.max(0, wrRouteDist - this.offsetYds);
        if (wrRouteDist < this.offsetYds * 0.75) {
          // Early off the snap: close in from pre-snap cushion toward receiver's hip
          targetPt = {
            x: wr.x,
            y: Math.max(1.2, wr.y + 1.2),
          };
        } else {
          targetPt = wr.getPointAtDistance(targetDist);
        }
      }

      const dx = targetPt.x - this.x;
      const dy = targetPt.y - this.y;
      const dist = Math.hypot(dx, dy);

      const speedFactor = this._stepTurnSpeedFactor(dt);
      if (dist > 0.02) {
        this.dirX = dx / dist;
        this.dirY = dy / dist;
        let moveSpeed;
        if (this.pumpRecoveryTimer > 0) {
          // After biting on a pump fake, recovery is strictly limited to top run speed (with turn penalty)
          moveSpeed = this.speed * speedFactor;
        } else {
          // Tight tracking when near the receiver, capped to realistic sprint speed when caught out of position
          const rawSpeed = Math.max(this.speed, dist * 6.5);
          moveSpeed =
            (dist > 4.0 ? Math.min(this.speed * 1.24, rawSpeed) : rawSpeed) * speedFactor;
        }
        const step = Math.min(dist, moveSpeed * dt);
        this.x += this.dirX * step;
        this.y += this.dirY * step;
        this.isMoving = true;
      } else {
        this.isMoving = false;
      }

      this.x = clamp(this.x, minX, maxX);
    }
  }

  class Football {
    constructor(startX, startY, targetX, targetY, baseThrowSpeed, loftAmount = 0, wind = null) {
      this.startX = startX;
      this.startY = startY;
      this.targetX = targetX;
      this.targetY = targetY;
      this.loftAmount = clamp(loftAmount, 0, 1);
      this.throwType = this.loftAmount < 0.25 ? 'BULLET' : this.loftAmount > 0.65 ? 'LOB' : 'TOUCH';

      this.windAx = wind ? wind.ax : 0;
      this.windAy = wind ? wind.ay : 0;

      this.x = startX;
      this.y = startY;
      this.z = BALL.RELEASE_HEIGHT_FT;

      const dx = targetX - startX;
      const dy = targetY - startY;
      const rawDist = Math.hypot(dx, dy);
      const dist = Math.max(BALL.MIN_THROW_DIST, rawDist);
      this.throwDist = rawDist;
      this.distanceTraveled = 0;
      this.reactionTriggered = false;

      this.dirX = rawDist > 1e-6 ? dx / rawDist : 0;
      this.dirY = rawDist > 1e-6 ? dy / rawDist : 1;
      this.angle = Math.atan2(this.dirY, this.dirX);

      // Interpolate speed and arc height between Bullet (loft = 0) and Lob (loft = 1)
      const speedMult =
        BALL.BULLET_SPEED_MULT +
        (BALL.LOB_SPEED_MULT - BALL.BULLET_SPEED_MULT) * this.loftAmount;
      const apexMult =
        BALL.BULLET_APEX_MULT +
        (BALL.LOB_APEX_MULT - BALL.BULLET_APEX_MULT) * this.loftAmount;

      const throwSpeed = baseThrowSpeed * speedMult;
      this.vx = this.dirX * throwSpeed;
      this.vy = this.dirY * throwSpeed;
      this.flightTimeToTarget = dist / throwSpeed;
      this.elapsed = 0;
      this.grounded = false;

      // Trail for post-play Throw Arc Replay Ghost
      this.trail = [{ x: this.x, y: this.y, z: this.z }];
      this._trailSampleTimer = 0;

      const z0 = BALL.RELEASE_HEIGHT_FT;
      const zt = BALL.TARGET_HEIGHT_FT;
      const baseApex = BALL.APEX_BASE_FT + BALL.APEX_PER_YARD_FT * dist;
      const apex = clamp(
        z0 + (baseApex - z0) * apexMult,
        z0 + 0.25,
        BALL.MAX_APEX_FT
      );

      const h1 = apex - z0;
      const h2 = apex - zt;
      const sumSqrt = Math.sqrt(h1) + Math.sqrt(h2);
      const T = this.flightTimeToTarget;

      this.gravity = (2 * sumSqrt * sumSqrt) / (T * T);
      this.vz0 = (2 * Math.sqrt(h1) * sumSqrt) / T;
      this.apexHeight = apex;
    }

    startImprovisation(targetX, targetY) {
      const minX = FIELD.SIDELINE_INBOUND_PAD + 0.5;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD - 0.5;
      this.improvTarget = {
        x: clamp(targetX, minX, maxX),
        y: Math.max(1.5, targetY),
      };
      this.turnDuration = 0.16;
      this.turnTimer = 0.16;
      this.turnMinSpeedFactor = 0.45;
    }

    update(dt) {
      if (this.grounded) return;

      this.elapsed += dt;
      const prevX = this.x;
      const prevY = this.y;
      const t = this.elapsed;
      this.x = this.startX + this.vx * t + 0.5 * this.windAx * t * t;
      this.y = this.startY + this.vy * t + 0.5 * this.windAy * t * t;
      this.distanceTraveled += Math.hypot(this.x - prevX, this.y - prevY);
      this.z =
        BALL.RELEASE_HEIGHT_FT +
        this.vz0 * t -
        0.5 * this.gravity * t * t;

      // Update instantaneous heading for curved wind flights
      const instVx = this.vx + this.windAx * t;
      const instVy = this.vy + this.windAy * t;
      const speed = Math.hypot(instVx, instVy);
      if (speed > 1e-4) {
        this.dirX = instVx / speed;
        this.dirY = instVy / speed;
        this.angle = Math.atan2(this.dirY, this.dirX);
      }

      this._trailSampleTimer += dt;
      if (this._trailSampleTimer >= 0.025) {
        this._trailSampleTimer = 0;
        this.trail.push({ x: this.x, y: this.y, z: Math.max(0, this.z) });
      }

      if (this.z <= 0) {
        this.z = 0;
        this.grounded = true;
        this.trail.push({ x: this.x, y: this.y, z: 0 });
      }
    }

    getPredictedLandingPoint() {
      const T = this.flightTimeToTarget;
      return {
        x: this.startX + this.vx * T + 0.5 * this.windAx * T * T,
        y: this.startY + this.vy * T + 0.5 * this.windAy * T * T,
      };
    }

    isOutOfPlayBounds() {
      return (
        this.x < -FIELD.SIDE_MARGIN - 5 ||
        this.x > FIELD.WIDTH + FIELD.SIDE_MARGIN + 5 ||
        this.y < FIELD.VIEW_MIN_Y - 5 ||
        this.y > FIELD.VIEW_MAX_Y + 12
      );
    }
  }

  class LaserRobot {
    constructor(x, y) {
      const cfg = SUPER_DEFENDERS.LASER_ROBOT;
      this.x = x;
      this.y = y;
      this.radius = cfg.RADIUS;
      this.fovRad = (cfg.FOV_DEG * Math.PI) / 180;
      this.halfFov = this.fovRad / 2;
      this.range = cfg.RANGE_YDS;
      this.turnSpeed = cfg.TURN_SPEED_RAD;
      this.pauseMin = cfg.PAUSE_MIN_SEC;
      this.pauseMax = cfg.PAUSE_MAX_SEC;

      this.angle = this._pickRandomLookAngle();
      this.targetAngle = this._pickRandomLookAngle();
      this.pauseTimer = 0;
      this.scanPhase = Math.random() * Math.PI * 2;
    }

    _pickRandomLookAngle() {
      for (let attempt = 0; attempt < 6; attempt++) {
        const tx = 3 + Math.random() * (FIELD.WIDTH - 6);
        const ty = -4 + Math.random() * (FIELD.PLAYABLE_DEPTH + 2);
        const dx = tx - this.x;
        const dy = ty - this.y;
        if (Math.hypot(dx, dy) > 4) {
          return Math.atan2(dy, dx);
        }
      }
      return -Math.PI / 2 + (Math.random() * 2 - 1) * 1.4;
    }

    startImprovisation(targetX, targetY) {
      const minX = FIELD.SIDELINE_INBOUND_PAD + 0.5;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD - 0.5;
      this.improvTarget = {
        x: clamp(targetX, minX, maxX),
        y: Math.max(1.5, targetY),
      };
      this.turnDuration = 0.16;
      this.turnTimer = 0.16;
      this.turnMinSpeedFactor = 0.45;
    }

    update(dt) {
      this.scanPhase += dt * 4.2;
      if (this.pauseTimer > 0) {
        this.pauseTimer -= dt;
        if (this.pauseTimer <= 0) {
          this.targetAngle = this._pickRandomLookAngle();
        }
        return;
      }

      const diff = Math.atan2(
        Math.sin(this.targetAngle - this.angle),
        Math.cos(this.targetAngle - this.angle)
      );
      const maxStep = this.turnSpeed * dt;
      if (Math.abs(diff) <= maxStep) {
        this.angle = this.targetAngle;
        this.pauseTimer =
          this.pauseMin + Math.random() * (this.pauseMax - this.pauseMin);
      } else {
        this.angle += Math.sign(diff) * maxStep;
      }
    }

    containsPoint(px, py) {
      const dx = px - this.x;
      const dy = py - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.range || dist < 0.01) return false;
      const ptAngle = Math.atan2(dy, dx);
      const diff = Math.atan2(
        Math.sin(ptAngle - this.angle),
        Math.cos(ptAngle - this.angle)
      );
      return Math.abs(diff) <= this.halfFov;
    }
  }

  global.QBEntities = {
    Quarterback,
    Receiver,
    Defender,
    Football,
    LaserRobot,
    clamp,
  };
})(window);
