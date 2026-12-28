(function (global) {
  'use strict';

  const FIELD = {
    WIDTH: 53.33,              // Standard football field width in yards
    PLAYABLE_DEPTH: 50.0,      // Playable depth from LOS (y = 0) to 50-yard top boundary
    VIEW_MIN_Y: -9.0,          // Visible yards behind LOS (QB pocket area)
    VIEW_MAX_Y: 53.0,          // Visible yards past LOS (buffer above 50-yard line)
    SIDE_MARGIN: 2.5,          // Extra visual margin outside each sideline (desktop)
    MOBILE_SIDE_MARGIN: 0.4,   // Tight visual margin on mobile to maximize field width
    SIDELINE_INBOUND_PAD: 0.9, // Inbound stopping distance from sideline
    HASH_LEFT: 23.58,          // NFL hash marks (centered at 26.665)
    HASH_RIGHT: 29.75,
  };

  const GAME = {
    VERSION: '4.43',
    DEFAULT_TURNS: 5,
    MIN_TURNS: 1,
    MAX_TURNS: 99,
    MAX_TURN_SCORE: 1000,
    SACK_DURATION: 5.0,          // Base seconds from snap to sack
    SNAP_DEBOUNCE_MS: 175,       // Lockout after snap to prevent double-click throws
    RESULT_DEBOUNCE_MS: 250,     // Brief lockout before clicking to advance from result screen
    END_SCREEN_LOCKOUT_MS: 900,  // Lockout on finish menu to prevent accidental dismissal
    PHYSICS_SUBSTEP: 0.005,      // 5ms physics substep for accurate catch intersection
    DRILL_DURATION: 120.0,       // 2:00 clock for 2-Minute Drill mode
    DRILL_SACK_TIME_PENALTY: 10, // Extra seconds burned on a sack in 2-Min Drill
    DRILL_SACK_YARD_LOSS: 5,     // Yards lost on a sack in 2-Min Drill
    DRILL_START_YARD: 20,        // Starting yard line for each 2-Min Drill drive
    DRILL_GOAL_LINE_YARD: 100,   // Goal line yardage (100 = opponent's 0)
    DRILL_END_ZONE_DEPTH: 10,    // Standard 10-yard end zone depth
    DRILL_HURRY_UP_SPEED: 3.35,  // Yards/sec offense jogs to the new LOS in bounds
    DRILL_HURRY_UP_SET_DELAY_SEC: 2.2, // Extra game seconds for ball spot & offense getting set
    DRILL_HURRY_UP_TIME_SCALE: 4.5, // Fast-forward multiplier for both hurry-up movement & clock
    ROUTE_FADE_DELAY_SEC: 1.0,   // Seconds after snap before fading play lines disappear
    ROUTE_FADE_DURATION_SEC: 0.45, // Smooth fade-out duration in seconds
    SIDELINE_CLOCK_STOP_YDS: 4.5,// Distance from sideline that stops the clock on a catch
    PUMP_FAKE_FREEZE_SEC: 0.42,  // How long a defender who bites freezes on a pump fake
    PUMP_FAKE_RECOVERY_SEC: 0.22,// Short QB throw recovery delay after pump fake
    PUMP_FAKE_TURN_PENALTY_SEC: 0.55, // Time for a bitten defender to turn & accelerate in the right direction
    PUMP_FAKE_TURN_MIN_SPEED: 0.15,   // Starting speed factor after biting before accelerating to top speed
    PUMP_FAKE_RECOVERY_CAP_SEC: 2.4,  // Duration during which bitten defender's recovery is capped to top run speed
  };

  const MODES = {
    full: {
      id: 'full',
      label: 'FULL GAME',
      description: '4×15:00 quarters vs CPU. 30s runoff outside 2:00, hurry-up under 2:00, punts, FGs, PAT/2-pt & auto-save.',
    },
    drill: {
      id: 'drill',
      label: '2-MIN DRILL',
      description: '4 downs, 10 yds from the 20. TDs score +2,500 pts; in-bounds catches burn hurry-up clock. INTs or 4th-down fails end the game.',
    },
    practice: {
      id: 'practice',
      label: 'PRACTICE',
      description: 'Unlimited reps. Pick any play and lock coverage to drill timing & reads.',
    },
  };

  const FULL_GAME = {
    QUARTER_DURATION: 900.0,     // 15:00 quarters
    OT_DURATION: 600.0,          // 10:00 NFL overtime period
    TWO_MIN_WARNING: 120.0,      // Clean stop at 2:00 in Q2 & Q4
    CLOCK_RUNOFF_SEC: 30.0,      // Auto runoff when clock is running outside 2:00
    PLAY_CLOCK_MAX_SEC: 40.0,    // Max clock runoff / pre-snap bleed per play (NFL 40s play clock)
    KNEEL_RUNOFF_SEC: 38.0,      // Clock burned on a QB kneel
    KNEEL_YARD_LOSS: 1,          // Yards lost on a QB kneel
    TIMEOUTS_PER_HALF: 3,        // 3 timeouts per half per team
    KICKOFF_YARD_LINE: 25,       // Drives after kickoffs start at own 25
    TOUCHBACK_YARD_LINE: 20,     // Punts into end zone spot at opp 20
    PAT_DISTANCE_YDS: 33,        // NFL 33-yard extra point kick
    TWO_PT_YARD_LINE: 98,        // 2-point conversion from opponent's 2-yd line
    MAX_FG_RANGE_YDS: 65,        // Max kickable FG distance
    FG_SNAP_HOLD_YDS: 17,        // 7-yd snap/hold + 10-yd end zone
    SHORT_YARDAGE_YARD_LINE: 95, // Inside opponent's 5 -> goal-line play pool
    SHORT_YARDAGE_TO_GO: 3,      // <= 3 yds to go -> mix in short-yardage plays
    AUDIBLES_PER_PLAY: 2,
    SAVE_STORAGE_KEY: 'qbGame.fullGameSave',
    SAVE_SCHEMA_VERSION: 1,
  };

  const BALL = {
    RELEASE_HEIGHT_FT: 7.0,
    TARGET_HEIGHT_FT: 5.0,
    MIN_THROW_DIST: 1.0,         // Yards
    APEX_BASE_FT: 7.3,
    APEX_PER_YARD_FT: 0.30,      // Peak height scales proportionally with throw distance
    MAX_APEX_FT: 30.0,
    BASE_RADIUS_YDS: 0.42,
    CHARGE_MIN_MS: 160,          // Hold < 160ms => Bullet pass
    CHARGE_MAX_MS: 650,          // Hold >= 650ms => Max Lob pass
    BULLET_SPEED_MULT: 1.18,     // Faster horizontal velocity on Bullet
    LOB_SPEED_MULT: 0.78,        // Slower horizontal velocity on Lob
    BULLET_APEX_MULT: 0.72,      // Flatter arc on Bullet
    LOB_APEX_MULT: 1.65,         // Higher arc on Lob to clear front defenders
    REACTION_MIN_THROW_YDS: 15.0,// Throws shorter than 15 yds: players run normal routes
    REACTION_TRIGGER_AIR_YDS: 10.0, // Ball travels 10 yds in the air before players react
  };

  const CATCH = {
    ON_TARGET_RADIUS: 1.15,      // Yards from receiver center (Green sweet spot)
    MID_ZONE_RADIUS: 1.75,       // Yards from receiver center (Yellow medium catch zone)
    ON_TARGET_Z_MIN: 4.0,        // Feet
    ON_TARGET_Z_MAX: 6.0,        // Feet
    OUTER_RADIUS: 2.35,          // Off-target tolerance lateral halo (Red outer zone, yards)
    OUTER_Z_MIN: 2.0,            // Off-target tolerance height min (feet)
    OUTER_Z_MAX: 8.0,            // Off-target tolerance height max (feet)
    IDEAL_Z: 5.0,                // Feet
    IN_STRIDE_MAX_YDS: 10.0,     // Max extra YAC yards when catching at full vertical speed
    IN_STRIDE_LATERAL_MULT: 0.5, // Side-to-side catches receive 50% of the vertical bonus
    IN_STRIDE_MIN_YDS: 0.4,      // Minimum YAC yards to trigger visible run-after-catch
  };

  const SCORING = {
    POINTS_PER_YARD: 10,         // 100 pts per 10 yards
    MAX_DISTANCE_BASE: 500,      // Up to 50 yards
    TOP_LINE_BONUS: 100,         // Guarantees full 500 dist pts for reaching 50-yard line
    TOP_LINE_THRESHOLD_Y: 49.25, // Fair threshold for touching the 50-yard line
    MAX_DISTANCE_POINTS: 500,
    MAX_ACCURACY_POINTS: 500,
    TOUCHDOWN_BONUS: 2500,       // +2,500 pts for scoring a TD in 2-Minute Drill
    INTERCEPTION_PENALTY: -250,
  };

  const DEFENSE = {
    TOTAL_PLAYERS: 11,           // Total defenders on the field
    BASE_RUSHERS: 4,             // Invisible pass rushers on a standard rush (leaves 7 visible)
    READ_DELAY_NORMAL: 1.0,      // Seconds after snap to reveal coverage color
    READ_DELAY_BLITZ: 0.5,       // Faster read reveal during a blitz
    BLITZ_TIME_REDUCTION: 2.0,   // Seconds removed from sack timer on blitz
    CORNER_BLITZ_CHANCE: 0.40,   // Chance a blitz play is a Corner Blitz instead of LB Blitz
    CORNER_BLITZ_SPEEDUP_SEC: 0.5, // Corner blitz arrives 0.5s faster than LB blitz
    CORNER_BLITZ_CHEAT_CHANCE: 0.55, // Chance blitzing corner cheats toward the LOS pre-snap
    CORNER_BLITZ_CHEAT_BONUS_SEC: 0.1, // Extra 0.1s head start when corner cheats in pre-snap
    YELLOW_OFFSET_YDS: 2.35,     // Distance ahead or behind receiver for yellow defender
    RED_FRONT_OFFSET_YDS: 2.25,  // Distance ahead for red bracket defender
    RED_BACK_OFFSET_YDS: 2.25,   // Distance behind for red bracket defender
    PRESS_CHANCE: 0.45,          // Chance a Yellow/Red line defender attempts a press bump
    PRESS_SUCCESS_CHANCE: 0.50,  // 50% bump success (slows WR), 50% missed bump (extra separation)
    PRESS_JAM_DURATION: 0.55,    // Seconds WR is delayed off the LOS on a successful bump
    PRESS_JAM_SPEED_FACTOR: 0.25,// WR speed multiplier during jam
    PRESS_MISS_OFFSET_YDS: 3.85, // Extra trailing cushion when defender whiffs the bump
    MAX_INTERCEPTION_PROB: 0.50, // Up to 50% INT chance when defender is closer
    CONTEST_PROXIMITY_YDS: 3.3,  // Distance where a nearby defender penalizes WR catch
    DEFENDER_RADIUS: 0.85,
    BALL_TRACK_CHANCE: 0.25,     // 25% chance defender notices deep ball adjustment
    COLLISION_BUFFER_YDS: 0.25,  // Minimum physical buffer beyond sum of radii
    ADJUST_OVERLAP_MOVING_SCORE: 400,  // Min catch score (>400) when defender overlaps WR while moving on adjustment
    ADJUST_OVERLAP_STOPPED_SCORE: 475, // Min catch score (>475) when defender overlaps WR while stopped on adjustment
    ZONE_LB_DEPTH_Y: 5.5,        // Pre-snap linebacker depth past LOS
    ZONE_LB_DROP_YDS: 3.0,       // Steps back LB takes into zone after snap
    ZONE_LB_RADIUS: 8.5,         // Zone awareness radius for LBs
    ZONE_LB_SHADOW_MAX_SEC: 1.35,// Max time LB shadows a crossing WR before returning to zone
    ZONE_LB_SPEED: 7.8,          // LB zone movement speed (yds/sec)
    ZONE_SAFETY_DEPTH_Y: 16.0,   // Pre-snap safety depth past LOS
    ZONE_SAFETY_DROP_YDS: 3.5,   // Steps back safety takes into deep zone after snap
    ZONE_SAFETY_RADIUS: 11.5,    // Zone awareness radius for safeties
    ZONE_SAFETY_SHADOW_MAX_SEC: 1.5, // Max time safety shadows a WR before returning to zone
    ZONE_SAFETY_DEEP_SHADOW_MAX_SEC: 3.6, // Extended shadow when trailing a deep route
    ZONE_SAFETY_DEEP_ROUTE_MIN_Y: 16.0,   // Route depth threshold considered a deep threat
    ZONE_SAFETY_DEEP_CUSHION_Y: 2.1,      // Over-the-top cushion when trailing deep routes
    ZONE_SAFETY_BOX_DEPTH_Y: 8.2,         // Shallower pre-snap depth when playing run support
    ZONE_SAFETY_BOX_REACT_DELAY: 0.62,    // Delay before a box safety recognizes pass and chases deep
    ZONE_SAFETY_SPEED: 8.6,      // Safety zone movement speed (yds/sec)
    ZONE_RETURN_SPEED_MULT: 0.72,// Speed multiplier when drifting back to zone anchor
    ZONE_BALL_CHASE_DELAY: 0.15, // Brief read delay before zone defenders break on a thrown ball
    SAFETY_BALL_REACT_PENALTY: 0.10, // Extra delay for safeties to pick up the ball and adjust
    FACING_AWAY_REACT_PENALTY: 0.50, // Delay when running downfield away from QB & not toward the ball
    ZONE_BALL_CHASE_SPEED_MULT: 1.06, // Burst speed multiplier chasing a thrown ball
    COLORS: {
      none: '#ffffff',
      green: '#22c55e',
      yellow: '#eab308',
      red: '#ef4444',
    },
  };

  const DIFFICULTIES = {
    no_defense: {
      id: 'no_defense',
      label: 'NO DEFENSE',
      description: 'No defenders. Open routes with a full 5-second pocket timer.',
      hasCoverage: false,
      coverageProbs: null,
      maxRedPerPlay: 0,
      blitzChance: 0,
      blitzGuaranteesGreen: false,
      frontReactDelay: 2.0,
      pumpBiteChance: 0,
    },
    easy: {
      id: 'easy',
      label: 'EASY',
      description: 'Defenders, press jams & coverage reads (50% Green, 30% Yellow, 20% Red) reveal 1s after snap.',
      hasCoverage: true,
      coverageProbs: { green: 0.50, yellow: 0.30, red: 0.20 },
      maxRedPerPlay: 1,
      blitzChance: 0,
      blitzGuaranteesGreen: false,
      frontReactDelay: 2.0,
      pumpBiteChance: 0.65,
    },
    medium: {
      id: 'medium',
      label: 'MEDIUM',
      description: 'Tighter coverage (25% Green, 55% Yellow, 20% Red) + 40% BLITZ!! chance (3s timer, 1 guaranteed Green).',
      hasCoverage: true,
      coverageProbs: { green: 0.25, yellow: 0.55, red: 0.20 },
      maxRedPerPlay: 2,
      blitzChance: 0.40,
      blitzGuaranteesGreen: true,
      frontReactDelay: 1.5,
      pumpBiteChance: 0.50,
    },
    hard: {
      id: 'hard',
      label: 'HARD',
      description: 'Lockdown defense (~5% Green, 55% Yellow, 40% Red), 4s timer + 50% BLITZ!! (2.5s timer, no guaranteed Green).',
      hasCoverage: true,
      coverageProbs: { green: 0.05, yellow: 0.55, red: 0.40 },
      maxRedPerPlay: 3,
      blitzChance: 0.50,
      blitzGuaranteesGreen: false,
      sackDuration: 4.0,
      blitzSackDuration: 2.5,
      frontReactDelay: 1.0,
      pumpBiteChance: 0.35,
    },
  };

  const WEATHER = {
    ACCEL_PER_MPH: 0.14,  // Yards/sec^2 drift per mph of wind
    BONUS_PER_MPH: 10,    // +10 bonus points per mph on completed catches
    MODES: {
      off: {
        id: 'off',
        label: 'OFF',
        description: 'Calm conditions. No wind drift.',
      },
      wind: {
        id: 'wind',
        label: 'WIND',
        description: 'Consistent direction with slight play-to-play variation. +10 pts/mph on completions.',
        baseMinMph: 6,
        baseMaxMph: 14,
        varianceMph: 2,
        minMph: 3,
        maxMph: 18,
      },
      torrential: {
        id: 'torrential',
        label: 'TORRENTIAL',
        description: 'Consistent direction with wild gusts varying up to 20 mph each play. +10 pts/mph on completions.',
        baseMinMph: 12,
        baseMaxMph: 20,
        varianceMph: 20,
        minMph: 4,
        maxMph: 34,
      },
    },
  };

  const ROUTE_LINES = {
    always: {
      id: 'always',
      label: 'ALWAYS ON',
      description: 'Route lines stay visible throughout the play.',
    },
    fade: {
      id: 'fade',
      label: 'FADE AFTER 1S',
      description: 'Route lines fade away 1 second after the snap — memorize the play!',
    },
  };

  const COVERAGE_COLORS = {
    on: {
      id: 'on',
      label: 'ON',
      description: 'Receivers reveal Green / Yellow / Red coverage color after the read delay.',
    },
    off: {
      id: 'off',
      label: 'OFF',
      description: 'Receivers stay white — read the defenders yourself with no color hints!',
    },
  };

  const SUPER_DEFENDERS = {
    BONUS_PER_COMPLETION: 500,
    LASER_ROBOT: {
      FOV_DEG: 30,
      RANGE_YDS: 72,
      TURN_SPEED_RAD: 1.15,
      PAUSE_MIN_SEC: 0.2,
      PAUSE_MAX_SEC: 0.55,
      SAFETY_MIN_Y: 20,
      SAFETY_MAX_Y: 28,
      STRONG_X_MIN: 31,
      STRONG_X_MAX: 38,
      WEAK_X_MIN: 15,
      WEAK_X_MAX: 22,
      RADIUS: 1.05,
    },
    MODES: {
      off: {
        id: 'off',
        label: 'OFF',
        description: 'Standard defense only.',
      },
      laser_robot: {
        id: 'laser_robot',
        label: 'LASER ROBOT',
        description: 'Adds a Laser Robot safety (30° vision cone zaps passes). +500 pts per completion!',
      },
    },
  };

  const RUN_MODES = {
    standard: {
      id: 'standard',
      label: 'STANDARD',
      description: 'Classic single break-tackle timing meter after picking your gap.',
    },
    experimental: {
      id: 'experimental',
      label: 'EXPERIMENTAL JUKE',
      description: 'Start with the basic meter, then hit up to 5 shifting juke meters after 2 yds — nail the 5th green for a big-run chance!',
    },
  };

  const RPO = {
    HANDOFF_WINDOW_SEC: 1.05,      // Post-snap window to hand off to RB
    RB_CLICK_RADIUS_YDS: 3.6,      // Generous click/tap radius around RB for handoff
    RB_RADIUS: 0.85,               // RB collision/render radius (yds)
    GAP_DECISION_SEC: 2.4,         // Max time to pick Left / Middle / Right gap
    METER_BASE_SPEED: 1.45,        // Base cursor sweeps per second across timing bar
    RB_RUN_SPEED: 9.2,             // Visual sprint speed during run-out animation
    FUMBLE_RED_CHANCE: 0.06,       // Small fumble risk on a RED miss into a crowded box (Medium/Hard)
    POINTS_PER_YARD: 14,           // Points per rushing yard in Drill/Practice
    BREAK_TACKLE_BONUS: 100,       // Bonus points for hitting GREEN sweet spot
    JUKE_TRIGGER_YDS: 2.0,         // Experimental mode: yards before first juke meter
    JUKE_MAX_ATTEMPTS: 5,          // Experimental mode: max consecutive juke meters
    JUKE_METER_BASE_SPEED: 1.52,   // Experimental mode: base juke needle speed (1x back-and-forth)
    JUKE_BONUS_POINTS: 45,         // Bonus points per successful juke in Drill/Practice
    JUKE_DISMISS_LOCKOUT_MS: 650,  // Wait timer after dismissing a juke to avoid accidental next-window clicks
    JUKE_FUMBLE_ZONE_WIDTH: 0.15,  // Experimental juke: 15% bar region where defender tries to strip the ball
    JUKE_FUMBLE_ZONE_CHANCE: 0.10, // 10% chance of forced fumble if cursor stops in the fumble region
  };

  const DEFAULT_QB = {
    id: 'qb1',
    name: 'QB',
    x: FIELD.WIDTH / 2,
    y: -5.5,
    radius: 0.9,
    throwSpeed: 24.0, // yards/sec
  };

  global.QBConfig = {
    FIELD,
    GAME,
    MODES,
    FULL_GAME,
    BALL,
    CATCH,
    SCORING,
    DEFENSE,
    DIFFICULTIES,
    WEATHER,
    ROUTE_LINES,
    COVERAGE_COLORS,
    SUPER_DEFENDERS,
    RUN_MODES,
    RPO,
    DEFAULT_QB,
    FORMATIONS: [],
    PLAYBOOK: [], // Populated by js/playbook.js
  };
})(window);
