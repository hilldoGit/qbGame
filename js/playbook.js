(function (global) {
  'use strict';

  const { FIELD } = global.QBConfig;
  const RIGHT_SIDE = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
  const LEFT_SIDE = FIELD.SIDELINE_INBOUND_PAD;

  // Compact receiver factory to keep 32+ plays clean & readable
  function wr(id, name, route, speed = 8.4, agility = 0.78, catchRating = 0.95) {
    return {
      id,
      role: 'WR',
      name,
      speed,
      agility,
      catch: catchRating,
      radius: 0.85,
      route,
    };
  }

  function te(id, name, route, speed = 7.4, agility = 0.70, catchRating = 0.98) {
    return {
      id,
      role: 'TE',
      name,
      speed,
      agility,
      catch: catchRating,
      radius: 0.95,
      route,
    };
  }

  const FORMATIONS = [
    { id: '3WR', label: '3 WR' },
    { id: '3WR_1TE', label: '3 WR • 1 TE' },
    { id: '4WR', label: '4 WR' },
    { id: '2WR_2TE', label: '2 WR • 2 TE' },
    { id: 'GOAL_LINE', label: 'GOAL LINE / SHORT' },
  ];

  // 112 plays total: 24 plays per standard formation + 16 goal-line/short plays
  const PLAYBOOK = [
    // =========================================================================
    // 3 WR (24 plays)
    // =========================================================================
    {
      id: 'slant-go-out',
      formation: '3WR',
      name: 'SLANT / GO / OUT',
      receivers: [
        wr('wr-slant', 'SLANT', [{ x: 9.5, y: 0 }, { x: 9.5, y: 5 }, { x: RIGHT_SIDE, y: 34 }], 8.2, 0.80, 0.95),
        wr('wr-go', 'GO', [{ x: 22.5, y: 0 }, { x: 22.5, y: 45 }], 8.6, 0.72, 0.94),
        wr('wr-out', 'OUT', [{ x: 36.0, y: 0 }, { x: 36.0, y: 14 }, { x: RIGHT_SIDE, y: 14 }], 8.0, 0.76, 0.96),
      ],
    },
    {
      id: '3wr-dagger',
      formation: '3WR',
      name: 'DAGGER',
      receivers: [
        wr('wr-dig-l', 'DIG', [{ x: 8.0, y: 0 }, { x: 8.0, y: 17 }, { x: 38.0, y: 17 }], 8.3, 0.79, 0.95),
        wr('wr-seam-clr', 'CLEAR SEAM', [{ x: 18.5, y: 0 }, { x: 18.5, y: 45 }], 8.7, 0.74, 0.94),
        wr('wr-drag-r', 'SHALLOW', [{ x: 44.5, y: 0 }, { x: 44.5, y: 6 }, { x: LEFT_SIDE + 2, y: 8 }], 8.1, 0.84, 0.96),
      ],
    },
    {
      id: '3wr-levels-left',
      formation: '3WR',
      name: 'LEVELS LEFT',
      receivers: [
        wr('wr-post-l', 'POST', [{ x: 8.0, y: 0 }, { x: 8.0, y: 15 }, { x: 26.5, y: 44 }], 8.5, 0.76, 0.94),
        wr('wr-in-mid', 'MID IN', [{ x: 36.0, y: 0 }, { x: 36.0, y: 13 }, { x: LEFT_SIDE + 2, y: 13 }], 8.2, 0.80, 0.96),
        wr('wr-in-low', 'SHALLOW IN', [{ x: 45.5, y: 0 }, { x: 45.5, y: 6 }, { x: LEFT_SIDE + 2, y: 6.5 }], 8.1, 0.84, 0.96),
      ],
    },
    {
      id: '3wr-curl-flat',
      formation: '3WR',
      name: 'CURL / CORNER',
      receivers: [
        wr('wr-curl-l', 'CURL', [{ x: 8.5, y: 0 }, { x: 8.5, y: 14 }, { x: 11.5, y: 11.5 }], 8.1, 0.84, 0.96),
        wr('wr-corner-s', 'CORNER', [{ x: 20.0, y: 0 }, { x: 20.0, y: 14 }, { x: LEFT_SIDE + 1, y: 31 }], 8.5, 0.78, 0.95),
        wr('wr-go-r', 'FADE', [{ x: 44.5, y: 0 }, { x: 44.5, y: 12 }, { x: RIGHT_SIDE, y: 44 }], 8.7, 0.74, 0.94),
      ],
    },
    {
      id: '3wr-scissors',
      formation: '3WR',
      name: 'SCISSORS',
      receivers: [
        wr('wr-post-sc', 'POST', [{ x: 8.5, y: 0 }, { x: 8.5, y: 13 }, { x: 27.5, y: 42 }], 8.5, 0.77, 0.94),
        wr('wr-corner-sc', 'CORNER', [{ x: 19.5, y: 0 }, { x: 19.5, y: 12 }, { x: LEFT_SIDE + 1, y: 29 }], 8.4, 0.79, 0.95),
        wr('wr-whip-r', 'WHIP', [{ x: 42.5, y: 0 }, { x: 42.5, y: 6 }, { x: 37.5, y: 8 }, { x: RIGHT_SIDE, y: 9 }], 8.0, 0.86, 0.96),
      ],
    },
    {
      id: '3wr-china-smash',
      formation: '3WR',
      name: 'CHINA SMASH',
      receivers: [
        wr('wr-in-short', 'CHINA IN', [{ x: 8.0, y: 0 }, { x: 8.0, y: 7 }, { x: 18.0, y: 7 }], 8.1, 0.85, 0.96),
        wr('wr-flag-s', 'CORNER', [{ x: 19.0, y: 0 }, { x: 19.0, y: 14 }, { x: LEFT_SIDE + 1, y: 32 }], 8.5, 0.78, 0.95),
        wr('wr-dig-r', 'DEEP DIG', [{ x: 44.5, y: 0 }, { x: 44.5, y: 18 }, { x: 14.0, y: 18 }], 8.4, 0.78, 0.95),
      ],
    },
    {
      id: '3wr-bunch-flood',
      formation: '3WR',
      name: 'BUNCH FLOOD',
      receivers: [
        wr('wr-bunch-go', 'SEAM GO', [{ x: 33.0, y: 0 }, { x: 33.0, y: 45 }], 8.7, 0.74, 0.94),
        wr('wr-bunch-out', 'SAIL', [{ x: 38.5, y: 0 }, { x: 38.5, y: 14 }, { x: RIGHT_SIDE, y: 22 }], 8.4, 0.78, 0.95),
        wr('wr-bunch-flat', 'SPEED OUT', [{ x: 44.0, y: 0 }, { x: 44.0, y: 6 }, { x: RIGHT_SIDE, y: 6 }], 8.1, 0.85, 0.96),
      ],
    },
    {
      id: '3wr-yankee-shot',
      formation: '3WR',
      name: 'YANKEE SHOT',
      receivers: [
        wr('wr-yk-post', 'DEEP POST', [{ x: 8.0, y: 0 }, { x: 8.0, y: 16 }, { x: 29.0, y: 44 }], 8.7, 0.75, 0.94),
        wr('wr-yk-over', 'DEEP CROSS', [{ x: 44.5, y: 0 }, { x: 44.5, y: 11 }, { x: LEFT_SIDE + 2, y: 26 }], 8.4, 0.78, 0.95),
        wr('wr-yk-hitch', 'CHECK HITCH', [{ x: 34.5, y: 0 }, { x: 34.5, y: 10 }, { x: 33.0, y: 8.5 }], 8.0, 0.84, 0.96),
      ],
    },
    {
      id: '3wr-double-moves',
      formation: '3WR',
      name: 'DOUBLE MOVES',
      receivers: [
        wr('wr-dm-sluggo', 'SLUGGO', [{ x: 8.0, y: 0 }, { x: 8.0, y: 6 }, { x: 14.5, y: 10 }, { x: 14.5, y: 55 }], 8.7, 0.78, 0.94),
        wr('wr-dm-whip', 'WHIP', [{ x: 20.0, y: 0 }, { x: 20.0, y: 6 }, { x: 25.0, y: 8 }, { x: 10.0, y: 10 }], 8.1, 0.86, 0.96),
        wr('wr-dm-outup', 'OUT & UP', [{ x: 45.0, y: 0 }, { x: 45.0, y: 10 }, { x: RIGHT_SIDE, y: 10 }, { x: RIGHT_SIDE, y: 55 }], 8.7, 0.77, 0.94),
      ],
    },
    {
      id: '3wr-mills',
      formation: '3WR',
      name: 'MILLS CONCEPT',
      receivers: [
        wr('wr-ml-post', 'POST', [{ x: 8.0, y: 0 }, { x: 8.0, y: 16 }, { x: 27.5, y: 55 }], 8.7, 0.76, 0.94),
        wr('wr-ml-dig', 'DIG', [{ x: 18.5, y: 0 }, { x: 18.5, y: 14 }, { x: 39.5, y: 14 }], 8.3, 0.80, 0.95),
        wr('wr-ml-cb', 'COMEBACK', [{ x: 45.0, y: 0 }, { x: 45.0, y: 22 }, { x: RIGHT_SIDE - 1.5, y: 17 }], 8.4, 0.81, 0.96),
      ],
    },
    {
      id: '3wr-bunch-left-sail',
      formation: '3WR',
      name: 'BUNCH LEFT SAIL',
      receivers: [
        wr('wr-bls-out', 'SPEED OUT', [{ x: 9.0, y: 0 }, { x: 9.0, y: 6 }, { x: LEFT_SIDE, y: 6 }], 8.1, 0.85, 0.96),
        wr('wr-bls-sail', 'SAIL', [{ x: 14.5, y: 0 }, { x: 14.5, y: 15 }, { x: LEFT_SIDE, y: 24 }], 8.4, 0.79, 0.95),
        wr('wr-bls-post', 'DEEP POST', [{ x: 20.0, y: 0 }, { x: 20.0, y: 16 }, { x: 36.5, y: 55 }], 8.7, 0.75, 0.94),
      ],
    },
    {
      id: '3wr-spacing',
      formation: '3WR',
      name: 'SPACING & CORNER',
      receivers: [
        wr('wr-sp-hitch', 'HITCH', [{ x: 8.0, y: 0 }, { x: 8.0, y: 7 }, { x: 9.5, y: 6 }], 8.1, 0.85, 0.96),
        wr('wr-sp-sit', 'SIT', [{ x: 21.5, y: 0 }, { x: 21.5, y: 8 }, { x: 24.5, y: 8 }], 8.0, 0.85, 0.96),
        wr('wr-sp-corner', 'DEEP CORNER', [{ x: 44.5, y: 0 }, { x: 44.5, y: 16 }, { x: RIGHT_SIDE - 1, y: 38 }], 8.6, 0.78, 0.95),
      ],
    },
    {
      id: '3wr-quick-slants',
      formation: '3WR',
      name: 'QUICK SLANTS & FLAT',
      receivers: [
        wr('wr-qs-l', 'SLANT', [{ x: 8.0, y: 0 }, { x: 8.0, y: 5 }, { x: 25.0, y: 14 }], 8.3, 0.86, 0.96),
        wr('wr-qs-flat', 'QUICK FLAT', [{ x: 18.5, y: 0 }, { x: 18.5, y: 4 }, { x: LEFT_SIDE + 1.5, y: 5 }], 8.2, 0.88, 0.97),
        wr('wr-qs-r', 'SLANT', [{ x: 45.0, y: 0 }, { x: 45.0, y: 5 }, { x: 28.0, y: 15 }], 8.3, 0.86, 0.96),
      ],
    },
    {
      id: '3wr-double-curls-dig',
      formation: '3WR',
      name: 'DOUBLE CURLS & DIG',
      receivers: [
        wr('wr-dcd-l', 'CURL', [{ x: 8.0, y: 0 }, { x: 8.0, y: 12 }, { x: 10.5, y: 10 }], 8.1, 0.85, 0.97),
        wr('wr-dcd-dig', 'MID DIG', [{ x: 20.0, y: 0 }, { x: 20.0, y: 14 }, { x: 38.0, y: 14 }], 8.3, 0.81, 0.96),
        wr('wr-dcd-r', 'CURL', [{ x: 45.0, y: 0 }, { x: 45.0, y: 12 }, { x: 42.5, y: 10 }], 8.1, 0.85, 0.97),
      ],
    },
    {
      id: '3wr-triangle-spot',
      formation: '3WR',
      name: 'TRIANGLE SPOT',
      receivers: [
        wr('wr-ts-snag', 'SNAG', [{ x: 9.0, y: 0 }, { x: 9.0, y: 7 }, { x: 14.0, y: 8 }], 8.1, 0.87, 0.97),
        wr('wr-ts-out', 'MID OUT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 12 }, { x: LEFT_SIDE + 1.5, y: 15 }], 8.3, 0.82, 0.96),
        wr('wr-ts-drag', 'SHALLOW', [{ x: 44.5, y: 0 }, { x: 44.5, y: 5.5 }, { x: 14.0, y: 7 }], 8.2, 0.86, 0.97),
      ],
    },
    {
      id: '3wr-bench-outs',
      formation: '3WR',
      name: 'BENCH DOUBLE OUT',
      receivers: [
        wr('wr-bo-l', 'SPEED OUT', [{ x: 11.5, y: 0 }, { x: 11.5, y: 10 }, { x: LEFT_SIDE + 1, y: 10 }], 8.2, 0.85, 0.96),
        wr('wr-bo-sit', 'MIDDLE SIT', [{ x: 24.5, y: 0 }, { x: 24.5, y: 8.5 }, { x: 26.5, y: 7.5 }], 8.0, 0.87, 0.97),
        wr('wr-bo-r', 'SPEED OUT', [{ x: 41.5, y: 0 }, { x: 41.5, y: 10 }, { x: RIGHT_SIDE - 1, y: 10 }], 8.2, 0.85, 0.96),
      ],
    },
    {
      id: '3wr-slot-fade-dig',
      formation: '3WR',
      name: 'SLOT FADE & DIG',
      receivers: [
        wr('wr-sfd-dig', 'DEEP DIG', [{ x: 8.0, y: 0 }, { x: 8.0, y: 16 }, { x: 36.0, y: 16 }], 8.4, 0.80, 0.95),
        wr('wr-sfd-fade', 'SLOT FADE', [{ x: 19.0, y: 0 }, { x: 19.0, y: 10 }, { x: 13.0, y: 45 }], 8.7, 0.76, 0.94),
        wr('wr-sfd-drag', 'SHALLOW', [{ x: 45.0, y: 0 }, { x: 45.0, y: 5.5 }, { x: 14.0, y: 7.5 }], 8.2, 0.85, 0.96),
      ],
    },
    {
      id: '3wr-mesh-wheel',
      formation: '3WR',
      name: 'MESH & WHEEL',
      receivers: [
        wr('wr-mw-whl', 'WHEEL', [{ x: 9.0, y: 0 }, { x: 9.0, y: 5 }, { x: LEFT_SIDE + 1.5, y: 11 }, { x: LEFT_SIDE + 1.5, y: 45 }], 8.7, 0.77, 0.94),
        wr('wr-mw-m1', 'MESH R', [{ x: 19.5, y: 0 }, { x: 19.5, y: 6 }, { x: RIGHT_SIDE - 2, y: 8 }], 8.2, 0.85, 0.96),
        wr('wr-mw-m2', 'MESH L', [{ x: 44.5, y: 0 }, { x: 44.5, y: 8 }, { x: 12.0, y: 10 }], 8.2, 0.85, 0.96),
      ],
    },
    {
      id: '3wr-flood-left',
      formation: '3WR',
      name: 'FLOOD LEFT',
      receivers: [
        wr('wr-fl-cor', 'CORNER', [{ x: 8.5, y: 0 }, { x: 8.5, y: 15 }, { x: LEFT_SIDE + 1, y: 33 }], 8.5, 0.78, 0.95),
        wr('wr-fl-out', 'MID OUT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 12 }, { x: LEFT_SIDE + 1, y: 12 }], 8.2, 0.83, 0.96),
        wr('wr-fl-post', 'CLEAR POST', [{ x: 45.0, y: 0 }, { x: 45.0, y: 15 }, { x: 26.5, y: 45 }], 8.6, 0.76, 0.94),
      ],
    },
    {
      id: '3wr-post-wheel-r',
      formation: '3WR',
      name: 'POST / WHEEL RIGHT',
      receivers: [
        wr('wr-pwr-cb', 'COMEBACK', [{ x: 8.0, y: 0 }, { x: 8.0, y: 20 }, { x: LEFT_SIDE + 1.5, y: 16 }], 8.4, 0.81, 0.96),
        wr('wr-pwr-post', 'POST', [{ x: 33.5, y: 0 }, { x: 33.5, y: 14 }, { x: 20.0, y: 44 }], 8.6, 0.76, 0.94),
        wr('wr-pwr-whl', 'WHEEL', [{ x: 44.5, y: 0 }, { x: 44.5, y: 5 }, { x: RIGHT_SIDE - 1, y: 11 }, { x: RIGHT_SIDE - 1, y: 45 }], 8.7, 0.77, 0.94),
      ],
    },
    {
      id: '3wr-slot-choice',
      formation: '3WR',
      name: 'SLOT CHOICE & POST',
      receivers: [
        wr('wr-sc-curl', 'CURL', [{ x: 8.0, y: 0 }, { x: 8.0, y: 13 }, { x: 10.5, y: 11 }], 8.1, 0.85, 0.96),
        wr('wr-sc-opt', 'CHOICE IN', [{ x: 20.5, y: 0 }, { x: 20.5, y: 9 }, { x: 17.0, y: 11 }, { x: 32.0, y: 13 }], 8.3, 0.86, 0.96),
        wr('wr-sc-post', 'SKINNY POST', [{ x: 45.0, y: 0 }, { x: 45.0, y: 16 }, { x: 35.0, y: 45 }], 8.7, 0.76, 0.94),
      ],
    },
    {
      id: '3wr-bunch-smash',
      formation: '3WR',
      name: 'BUNCH SMASH RIGHT',
      receivers: [
        wr('wr-bsr-hitch', 'POINT HITCH', [{ x: 33.5, y: 0 }, { x: 33.5, y: 7 }, { x: 35.0, y: 6 }], 8.1, 0.86, 0.97),
        wr('wr-bsr-cor', 'CORNER', [{ x: 38.5, y: 0 }, { x: 38.5, y: 14 }, { x: RIGHT_SIDE - 1, y: 31 }], 8.5, 0.78, 0.95),
        wr('wr-bsr-cross', 'DEEP CROSS', [{ x: 44.5, y: 0 }, { x: 44.5, y: 11 }, { x: 10.0, y: 23 }], 8.4, 0.80, 0.95),
      ],
    },
    {
      id: '3wr-cross-comeback',
      formation: '3WR',
      name: 'CROSS & COMEBACK',
      receivers: [
        wr('wr-cc-cb', 'COMEBACK', [{ x: 8.0, y: 0 }, { x: 8.0, y: 21 }, { x: LEFT_SIDE + 1.5, y: 16.5 }], 8.4, 0.81, 0.96),
        wr('wr-cc-over', 'DEEP OVER', [{ x: 19.0, y: 0 }, { x: 19.0, y: 11 }, { x: RIGHT_SIDE - 2, y: 24 }], 8.5, 0.79, 0.95),
        wr('wr-cc-go', 'CLEAR GO', [{ x: 45.5, y: 0 }, { x: 45.5, y: 45 }], 8.7, 0.74, 0.94),
      ],
    },
    {
      id: '3wr-snag-corner-r',
      formation: '3WR',
      name: 'RIGHT SNAG CORNER',
      receivers: [
        wr('wr-scr-dig', 'MID DIG', [{ x: 8.0, y: 0 }, { x: 8.0, y: 14 }, { x: 30.0, y: 14 }], 8.3, 0.81, 0.96),
        wr('wr-scr-snag', 'SNAG', [{ x: 35.0, y: 0 }, { x: 35.0, y: 7 }, { x: 39.5, y: 8 }], 8.1, 0.87, 0.97),
        wr('wr-scr-cor', 'CORNER', [{ x: 44.5, y: 0 }, { x: 44.5, y: 13 }, { x: RIGHT_SIDE - 1, y: 30 }], 8.5, 0.79, 0.95),
      ],
    },

    // =========================================================================
    // 3 WR • 1 TE (24 plays)
    // =========================================================================
    {
      id: 'four-verts-te-drag',
      formation: '3WR_1TE',
      name: 'VERTS & TE DRAG',
      receivers: [
        wr('wr-left-go', 'GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 45 }], 8.7, 0.74, 0.94),
        wr('wr-slot-seam', 'SEAM', [{ x: 18.5, y: 0 }, { x: 18.5, y: 12 }, { x: 23.0, y: 44 }], 8.4, 0.78, 0.95),
        te('te-drag', 'TE DRAG', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5.5 }, { x: LEFT_SIDE, y: 7 }], 7.3, 0.70, 0.98),
        wr('wr-right-go', 'GO', [{ x: 45.5, y: 0 }, { x: 45.5, y: 45 }], 8.6, 0.75, 0.94),
      ],
    },
    {
      id: 'smash-corner-te',
      formation: '3WR_1TE',
      name: 'SMASH & TE SEAM',
      receivers: [
        wr('wr-hitch', 'HITCH', [{ x: 7.0, y: 0 }, { x: 7.0, y: 11 }, { x: 8.5, y: 9 }], 8.1, 0.84, 0.96),
        wr('wr-corner', 'CORNER', [{ x: 17.5, y: 0 }, { x: 17.5, y: 14 }, { x: LEFT_SIDE, y: 31 }], 8.4, 0.78, 0.95),
        te('te-seam', 'TE SEAM', [{ x: 32.0, y: 0 }, { x: 32.0, y: 24 }, { x: 27.0, y: 44 }], 7.4, 0.68, 0.98),
        wr('wr-slant-r', 'SLANT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 6 }, { x: 14.0, y: 28 }], 8.3, 0.82, 0.95),
      ],
    },
    {
      id: 'mesh-cross-te',
      formation: '3WR_1TE',
      name: 'MESH CROSS',
      receivers: [
        wr('wr-left-post', 'POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 16 }, { x: 25.0, y: 44 }], 8.5, 0.76, 0.94),
        wr('wr-mesh-l', 'CROSS', [{ x: 18.0, y: 0 }, { x: 18.0, y: 7 }, { x: RIGHT_SIDE, y: 10 }], 8.1, 0.82, 0.96),
        te('te-mesh-r', 'TE CROSS', [{ x: 34.5, y: 0 }, { x: 34.5, y: 10 }, { x: LEFT_SIDE, y: 12.5 }], 7.3, 0.70, 0.98),
        wr('wr-right-corner', 'CORNER', [{ x: 44.0, y: 0 }, { x: 44.0, y: 14 }, { x: RIGHT_SIDE, y: 30 }], 8.4, 0.78, 0.95),
      ],
    },
    {
      id: 'double-posts-te-out',
      formation: '3WR_1TE',
      name: 'DOUBLE POSTS & TE OUT',
      receivers: [
        wr('wr-post-l', 'POST', [{ x: 8.5, y: 0 }, { x: 8.5, y: 14 }, { x: 24.0, y: 44 }], 8.5, 0.76, 0.94),
        wr('wr-dig', 'DIG', [{ x: 17.5, y: 0 }, { x: 17.5, y: 16 }, { x: RIGHT_SIDE, y: 16 }], 8.2, 0.79, 0.95),
        te('te-out', 'TE OUT', [{ x: 35.0, y: 0 }, { x: 35.0, y: 8 }, { x: RIGHT_SIDE, y: 8 }], 7.4, 0.72, 0.98),
        wr('wr-post-r', 'POST', [{ x: 45.0, y: 0 }, { x: 45.0, y: 14 }, { x: 29.5, y: 44 }], 8.5, 0.76, 0.94),
      ],
    },
    {
      id: '3wr1te-drive',
      formation: '3WR_1TE',
      name: 'DRIVE CONCEPT',
      receivers: [
        wr('wr-drv-clear', 'GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 45 }], 8.6, 0.75, 0.94),
        wr('wr-drv-drag', 'SHALLOW', [{ x: 18.0, y: 0 }, { x: 18.0, y: 5.5 }, { x: RIGHT_SIDE, y: 7.5 }], 8.2, 0.84, 0.96),
        te('te-drv-dig', 'TE DIG', [{ x: 34.0, y: 0 }, { x: 34.0, y: 13 }, { x: 14.0, y: 13 }], 7.4, 0.72, 0.98),
        wr('wr-drv-comeback', 'COMEBACK', [{ x: 45.5, y: 0 }, { x: 45.5, y: 20 }, { x: RIGHT_SIDE - 1.5, y: 16 }], 8.4, 0.80, 0.95),
      ],
    },
    {
      id: '3wr1te-te-corner-flood',
      formation: '3WR_1TE',
      name: 'TE CORNER FLOOD',
      receivers: [
        wr('wr-cf-slant', 'SLANT', [{ x: 8.0, y: 0 }, { x: 8.0, y: 6 }, { x: 28.0, y: 21 }], 8.3, 0.82, 0.95),
        te('te-cf-corner', 'TE CORNER', [{ x: 33.5, y: 0 }, { x: 33.5, y: 12 }, { x: RIGHT_SIDE, y: 27 }], 7.5, 0.71, 0.98),
        wr('wr-cf-out', 'OUT', [{ x: 39.5, y: 0 }, { x: 39.5, y: 7 }, { x: RIGHT_SIDE, y: 7 }], 8.1, 0.84, 0.96),
        wr('wr-cf-go', 'GO', [{ x: 46.0, y: 0 }, { x: 46.0, y: 45 }], 8.7, 0.74, 0.94),
      ],
    },
    {
      id: '3wr1te-stick-nod',
      formation: '3WR_1TE',
      name: 'STICK & NOD',
      receivers: [
        wr('wr-sn-post', 'SKINNY POST', [{ x: 8.0, y: 0 }, { x: 8.0, y: 16 }, { x: 17.5, y: 44 }], 8.6, 0.76, 0.94),
        wr('wr-sn-in', 'SLANT', [{ x: 18.5, y: 0 }, { x: 18.5, y: 6 }, { x: 34.0, y: 17 }], 8.2, 0.82, 0.96),
        te('te-sn-stick', 'TE STICK', [{ x: 33.5, y: 0 }, { x: 33.5, y: 7 }, { x: 36.5, y: 7.5 }], 7.4, 0.74, 0.98),
        wr('wr-sn-fade', 'FADE', [{ x: 45.0, y: 0 }, { x: 45.0, y: 10 }, { x: RIGHT_SIDE, y: 44 }], 8.6, 0.75, 0.94),
      ],
    },
    {
      id: '3wr1te-shallow-cross-post',
      formation: '3WR_1TE',
      name: 'TE DEEP OVER',
      receivers: [
        wr('wr-tdo-curl', 'CURL', [{ x: 8.0, y: 0 }, { x: 8.0, y: 13 }, { x: 10.5, y: 10.5 }], 8.1, 0.84, 0.96),
        te('te-tdo-over', 'TE OVER', [{ x: 19.5, y: 0 }, { x: 19.5, y: 11 }, { x: RIGHT_SIDE - 2, y: 24 }], 7.5, 0.70, 0.98),
        wr('wr-tdo-seam', 'SEAM', [{ x: 35.0, y: 0 }, { x: 35.0, y: 45 }], 8.6, 0.75, 0.94),
        wr('wr-tdo-drag', 'DRAG', [{ x: 45.5, y: 0 }, { x: 45.5, y: 5 }, { x: LEFT_SIDE + 2, y: 7 }], 8.2, 0.83, 0.96),
      ],
    },
    {
      id: '3wr1te-ohio',
      formation: '3WR_1TE',
      name: 'OHIO CONCEPT',
      receivers: [
        wr('wr-oh-go', 'GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 55 }], 8.7, 0.74, 0.94),
        wr('wr-oh-out', 'OUT', [{ x: 18.5, y: 0 }, { x: 18.5, y: 10 }, { x: LEFT_SIDE + 1, y: 10 }], 8.2, 0.83, 0.96),
        te('te-oh-post', 'TE POST', [{ x: 33.5, y: 0 }, { x: 33.5, y: 14 }, { x: 22.0, y: 42 }], 7.5, 0.71, 0.98),
        wr('wr-oh-dig', 'DIG', [{ x: 45.5, y: 0 }, { x: 45.5, y: 16 }, { x: 18.0, y: 16 }], 8.4, 0.79, 0.95),
      ],
    },
    {
      id: '3wr1te-post-corner-wheel',
      formation: '3WR_1TE',
      name: 'POST-CORNER WHEEL',
      receivers: [
        wr('wr-pcw-pc', 'POST-CORNER', [{ x: 8.0, y: 0 }, { x: 8.0, y: 13 }, { x: 15.0, y: 20 }, { x: LEFT_SIDE + 1, y: 40 }], 8.6, 0.78, 0.95),
        wr('wr-pcw-drag', 'DRAG', [{ x: 19.0, y: 0 }, { x: 19.0, y: 5.5 }, { x: RIGHT_SIDE - 2, y: 7.5 }], 8.2, 0.84, 0.96),
        te('te-pcw-wheel', 'TE WHEEL', [{ x: 33.5, y: 0 }, { x: 33.5, y: 4 }, { x: 41.0, y: 9 }, { x: 41.0, y: 44 }], 7.6, 0.72, 0.98),
        wr('wr-pcw-slant', 'SLANT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 6 }, { x: 26.0, y: 20 }], 8.3, 0.82, 0.95),
      ],
    },
    {
      id: '3wr1te-z-spot',
      formation: '3WR_1TE',
      name: 'Z-SPOT',
      receivers: [
        wr('wr-zs-post', 'DEEP POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 17 }, { x: 26.5, y: 55 }], 8.7, 0.75, 0.94),
        te('te-zs-corner', 'TE CORNER', [{ x: 33.0, y: 0 }, { x: 33.0, y: 13 }, { x: RIGHT_SIDE - 1, y: 30 }], 7.5, 0.71, 0.98),
        wr('wr-zs-snag', 'SNAG', [{ x: 39.0, y: 0 }, { x: 39.0, y: 7 }, { x: 34.5, y: 8 }], 8.1, 0.85, 0.96),
        wr('wr-zs-flat', 'FLAT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 4 }, { x: RIGHT_SIDE, y: 5 }], 8.2, 0.85, 0.96),
      ],
    },
    {
      id: '3wr1te-sluggo-seam',
      formation: '3WR_1TE',
      name: 'SLUGGO & SEAM',
      receivers: [
        wr('wr-sls-sluggo', 'SLUGGO', [{ x: 8.0, y: 0 }, { x: 8.0, y: 6 }, { x: 14.5, y: 10.5 }, { x: 14.5, y: 55 }], 8.7, 0.78, 0.94),
        wr('wr-sls-curl', 'CURL', [{ x: 19.0, y: 0 }, { x: 19.0, y: 13 }, { x: 21.5, y: 11 }], 8.1, 0.84, 0.96),
        te('te-sls-seam', 'TE SEAM', [{ x: 33.5, y: 0 }, { x: 33.5, y: 55 }], 7.5, 0.70, 0.98),
        wr('wr-sls-outup', 'OUT & UP', [{ x: 45.5, y: 0 }, { x: 45.5, y: 10 }, { x: RIGHT_SIDE, y: 10 }, { x: RIGHT_SIDE, y: 55 }], 8.7, 0.77, 0.94),
      ],
    },
    {
      id: '3wr1te-slant-flat-sit',
      formation: '3WR_1TE',
      name: 'SLANT / FLAT / TE SIT',
      receivers: [
        wr('wr-sfs-sl', 'QUICK SLANT', [{ x: 8.0, y: 0 }, { x: 8.0, y: 5 }, { x: 24.0, y: 13 }], 8.3, 0.86, 0.96),
        wr('wr-sfs-fl', 'SLOT FLAT', [{ x: 18.0, y: 0 }, { x: 18.0, y: 4 }, { x: LEFT_SIDE + 1.5, y: 5 }], 8.2, 0.88, 0.97),
        te('te-sfs-sit', 'TE SIT', [{ x: 33.0, y: 0 }, { x: 33.0, y: 8.5 }, { x: 29.0, y: 8 }], 7.5, 0.76, 0.98),
        wr('wr-sfs-dig', 'MID DIG', [{ x: 45.5, y: 0 }, { x: 45.5, y: 14 }, { x: 22.0, y: 14 }], 8.3, 0.81, 0.96),
      ],
    },
    {
      id: '3wr1te-west-coast-stick',
      formation: '3WR_1TE',
      name: 'TE STICK & CURLS',
      receivers: [
        wr('wr-wcs-l', 'CURL', [{ x: 7.5, y: 0 }, { x: 7.5, y: 11 }, { x: 10.0, y: 9.5 }], 8.1, 0.86, 0.97),
        wr('wr-wcs-out', 'QUICK OUT', [{ x: 18.5, y: 0 }, { x: 18.5, y: 6.5 }, { x: LEFT_SIDE + 1.5, y: 6.5 }], 8.2, 0.87, 0.97),
        te('te-wcs-stk', 'TE STICK', [{ x: 33.5, y: 0 }, { x: 33.5, y: 6.5 }, { x: 36.5, y: 7 }], 7.5, 0.78, 0.98),
        wr('wr-wcs-r', 'CURL', [{ x: 45.5, y: 0 }, { x: 45.5, y: 11 }, { x: 43.0, y: 9.5 }], 8.1, 0.86, 0.97),
      ],
    },
    {
      id: '3wr1te-shallow-levels',
      formation: '3WR_1TE',
      name: 'SHALLOW LEVELS',
      receivers: [
        wr('wr-shl-hi', 'MID IN', [{ x: 7.5, y: 0 }, { x: 7.5, y: 12.5 }, { x: 36.0, y: 12.5 }], 8.3, 0.82, 0.96),
        wr('wr-shl-lo', 'SHALLOW', [{ x: 18.0, y: 0 }, { x: 18.0, y: 5.5 }, { x: RIGHT_SIDE - 2, y: 6.5 }], 8.2, 0.86, 0.97),
        te('te-shl-cr', 'TE CROSS', [{ x: 33.5, y: 0 }, { x: 33.5, y: 9 }, { x: 12.0, y: 10.5 }], 7.5, 0.74, 0.98),
        wr('wr-shl-ht', 'HITCH', [{ x: 45.5, y: 0 }, { x: 45.5, y: 10 }, { x: 43.5, y: 8.5 }], 8.1, 0.86, 0.97),
      ],
    },
    {
      id: '3wr1te-mid-bench-drag',
      formation: '3WR_1TE',
      name: 'MID BENCH & TE DRAG',
      receivers: [
        wr('wr-mbd-l', 'BENCH OUT', [{ x: 10.5, y: 0 }, { x: 10.5, y: 12 }, { x: LEFT_SIDE + 1, y: 12 }], 8.2, 0.84, 0.96),
        wr('wr-mbd-sit', 'SLOT CURL', [{ x: 20.5, y: 0 }, { x: 20.5, y: 10 }, { x: 22.5, y: 8.5 }], 8.1, 0.86, 0.97),
        te('te-mbd-dr', 'TE DRAG', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5.5 }, { x: 12.0, y: 6.5 }], 7.4, 0.75, 0.98),
        wr('wr-mbd-r', 'BENCH OUT', [{ x: 42.5, y: 0 }, { x: 42.5, y: 12 }, { x: RIGHT_SIDE - 1, y: 12 }], 8.2, 0.84, 0.96),
      ],
    },
    {
      id: '3wr1te-y-cross',
      formation: '3WR_1TE',
      name: 'Y-CROSS',
      receivers: [
        wr('wr-yc-go', 'CLEAR GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 45 }], 8.7, 0.75, 0.94),
        wr('wr-yc-drag', 'SHALLOW', [{ x: 18.5, y: 0 }, { x: 18.5, y: 5.5 }, { x: RIGHT_SIDE - 2, y: 7 }], 8.2, 0.85, 0.96),
        te('te-yc-cross', 'Y-CROSS', [{ x: 33.5, y: 0 }, { x: 33.5, y: 11 }, { x: LEFT_SIDE + 2, y: 22 }], 7.5, 0.72, 0.98),
        wr('wr-yc-curl', 'DEEP CURL', [{ x: 45.5, y: 0 }, { x: 45.5, y: 16 }, { x: 43.0, y: 13.5 }], 8.3, 0.83, 0.96),
      ],
    },
    {
      id: '3wr1te-pa-shot',
      formation: '3WR_1TE',
      name: 'PA DEEP SHOT',
      receivers: [
        wr('wr-pas-post', 'DEEP POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 17 }, { x: 26.5, y: 45 }], 8.7, 0.75, 0.94),
        wr('wr-pas-over', 'DEEP CROSS', [{ x: 18.5, y: 0 }, { x: 18.5, y: 12 }, { x: RIGHT_SIDE - 2, y: 27 }], 8.5, 0.78, 0.95),
        te('te-pas-flat', 'TE CHECK', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5 }, { x: 41.0, y: 6.5 }], 7.4, 0.74, 0.98),
        wr('wr-pas-fade', 'FADE', [{ x: 45.5, y: 0 }, { x: 45.5, y: 12 }, { x: RIGHT_SIDE - 1, y: 45 }], 8.7, 0.74, 0.94),
      ],
    },
    {
      id: '3wr1te-te-seam-whip',
      formation: '3WR_1TE',
      name: 'TE SEAM & WHIP',
      receivers: [
        wr('wr-tsw-out', 'DEEP OUT', [{ x: 9.0, y: 0 }, { x: 9.0, y: 15 }, { x: LEFT_SIDE + 1, y: 15 }], 8.3, 0.81, 0.96),
        wr('wr-tsw-whip', 'WHIP', [{ x: 19.0, y: 0 }, { x: 19.0, y: 6 }, { x: 24.0, y: 7.5 }, { x: 10.5, y: 9 }], 8.2, 0.87, 0.96),
        te('te-tsw-seam', 'TE SEAM', [{ x: 33.5, y: 0 }, { x: 33.5, y: 15 }, { x: 30.5, y: 45 }], 7.6, 0.71, 0.98),
        wr('wr-tsw-cb', 'COMEBACK', [{ x: 45.5, y: 0 }, { x: 45.5, y: 20 }, { x: RIGHT_SIDE - 1.5, y: 16 }], 8.4, 0.80, 0.96),
      ],
    },
    {
      id: '3wr1te-flood-left-te',
      formation: '3WR_1TE',
      name: 'TE FLOOD LEFT',
      receivers: [
        wr('wr-flt-go', 'GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 45 }], 8.7, 0.74, 0.94),
        wr('wr-flt-out', 'SAIL OUT', [{ x: 18.0, y: 0 }, { x: 18.0, y: 14 }, { x: LEFT_SIDE + 1, y: 21 }], 8.4, 0.79, 0.95),
        te('te-flt-flat', 'TE FLAT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5 }, { x: LEFT_SIDE + 2, y: 6.5 }], 7.4, 0.74, 0.98),
        wr('wr-flt-dig', 'BACK DIG', [{ x: 45.5, y: 0 }, { x: 45.5, y: 16 }, { x: 18.0, y: 16 }], 8.3, 0.80, 0.96),
      ],
    },
    {
      id: '3wr1te-dagger-right',
      formation: '3WR_1TE',
      name: 'RIGHT DAGGER',
      receivers: [
        wr('wr-dr-drag', 'SHALLOW', [{ x: 8.0, y: 0 }, { x: 8.0, y: 5.5 }, { x: 38.0, y: 7.5 }], 8.2, 0.85, 0.96),
        wr('wr-dr-seam', 'CLEAR SEAM', [{ x: 34.5, y: 0 }, { x: 34.5, y: 45 }], 8.7, 0.75, 0.94),
        te('te-dr-flat', 'TE OUT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 7 }, { x: LEFT_SIDE + 1.5, y: 7.5 }], 7.4, 0.74, 0.98),
        wr('wr-dr-dig', 'DEEP DIG', [{ x: 45.5, y: 0 }, { x: 45.5, y: 17 }, { x: 15.0, y: 17 }], 8.4, 0.79, 0.95),
      ],
    },
    {
      id: '3wr1te-double-out-post',
      formation: '3WR_1TE',
      name: 'DOUBLE OUT & POST',
      receivers: [
        wr('wr-dop-out', 'SPEED OUT', [{ x: 9.0, y: 0 }, { x: 9.0, y: 9 }, { x: LEFT_SIDE + 1, y: 9 }], 8.2, 0.85, 0.96),
        wr('wr-dop-post', 'POST', [{ x: 19.0, y: 0 }, { x: 19.0, y: 14 }, { x: 31.0, y: 45 }], 8.6, 0.77, 0.94),
        te('te-dop-out', 'TE OUT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 9 }, { x: RIGHT_SIDE - 1, y: 9 }], 7.5, 0.74, 0.98),
        wr('wr-dop-fade', 'FADE', [{ x: 45.5, y: 0 }, { x: 45.5, y: 12 }, { x: RIGHT_SIDE - 1, y: 45 }], 8.7, 0.75, 0.94),
      ],
    },
    {
      id: '3wr1te-te-corner-post',
      formation: '3WR_1TE',
      name: 'TE CORNER-POST',
      receivers: [
        wr('wr-tcp-hitch', 'HITCH', [{ x: 7.5, y: 0 }, { x: 7.5, y: 9 }, { x: 9.5, y: 7.5 }], 8.1, 0.86, 0.97),
        wr('wr-tcp-cross', 'SHALLOW', [{ x: 18.5, y: 0 }, { x: 18.5, y: 6 }, { x: RIGHT_SIDE - 2, y: 8 }], 8.2, 0.85, 0.96),
        te('te-tcp-cp', 'TE COR-POST', [{ x: 33.5, y: 0 }, { x: 33.5, y: 11 }, { x: 40.5, y: 18 }, { x: 26.5, y: 42 }], 7.6, 0.73, 0.98),
        wr('wr-tcp-out', 'DEEP OUT', [{ x: 45.0, y: 0 }, { x: 45.0, y: 16 }, { x: RIGHT_SIDE - 1, y: 16 }], 8.3, 0.81, 0.96),
      ],
    },
    {
      id: '3wr1te-bunch-te-sail',
      formation: '3WR_1TE',
      name: 'BUNCH TE SAIL',
      receivers: [
        wr('wr-bts-sl', 'BACK SLANT', [{ x: 8.0, y: 0 }, { x: 8.0, y: 6 }, { x: 26.0, y: 18 }], 8.3, 0.84, 0.96),
        te('te-bts-seam', 'TE CLEAR', [{ x: 32.5, y: 0 }, { x: 32.5, y: 45 }], 7.6, 0.71, 0.98),
        wr('wr-bts-sail', 'SAIL', [{ x: 38.5, y: 0 }, { x: 38.5, y: 14 }, { x: RIGHT_SIDE - 1, y: 23 }], 8.4, 0.79, 0.95),
        wr('wr-bts-flat', 'SPEED FLAT', [{ x: 44.5, y: 0 }, { x: 44.5, y: 5.5 }, { x: RIGHT_SIDE - 1, y: 6 }], 8.2, 0.86, 0.97),
      ],
    },

    // =========================================================================
    // 4 WR (24 plays)
    // =========================================================================
    {
      id: 'trips-right-flood',
      formation: '4WR',
      name: 'TRIPS RIGHT FLOOD',
      receivers: [
        wr('wr-back-post', 'POST', [{ x: 8.0, y: 0 }, { x: 8.0, y: 15 }, { x: 26.5, y: 44 }], 8.5, 0.76, 0.94),
        wr('wr-trips-go', 'GO', [{ x: 33.0, y: 0 }, { x: 33.0, y: 45 }], 8.6, 0.74, 0.94),
        wr('wr-trips-out', 'DEEP OUT', [{ x: 39.5, y: 0 }, { x: 39.5, y: 18 }, { x: RIGHT_SIDE, y: 18 }], 8.1, 0.78, 0.96),
        wr('wr-trips-flat', 'QUICK OUT', [{ x: 46.0, y: 0 }, { x: 46.0, y: 6 }, { x: RIGHT_SIDE, y: 6 }], 8.0, 0.84, 0.96),
      ],
    },
    {
      id: 'spread-comebacks',
      formation: '4WR',
      name: 'SPREAD COMEBACKS',
      receivers: [
        wr('wr-comeback-l', 'COMEBACK', [{ x: 8.5, y: 0 }, { x: 8.5, y: 22 }, { x: LEFT_SIDE + 1.5, y: 17 }], 8.4, 0.80, 0.96),
        wr('wr-slot-slant', 'SLANT', [{ x: 19.0, y: 0 }, { x: 19.0, y: 6 }, { x: RIGHT_SIDE, y: 29 }], 8.2, 0.82, 0.95),
        wr('wr-slot-seam', 'SEAM', [{ x: 34.0, y: 0 }, { x: 34.0, y: 45 }], 8.6, 0.75, 0.94),
        wr('wr-comeback-r', 'OUT', [{ x: 43.0, y: 0 }, { x: 43.0, y: 15 }, { x: RIGHT_SIDE, y: 15 }], 8.1, 0.78, 0.95),
      ],
    },
    {
      id: '4wr-all-verts',
      formation: '4WR',
      name: 'FOUR VERTICALS',
      receivers: [
        wr('wr-4v-1', 'GO', [{ x: 7.0, y: 0 }, { x: 7.0, y: 45 }], 8.7, 0.74, 0.94),
        wr('wr-4v-2', 'SEAM', [{ x: 18.0, y: 0 }, { x: 18.0, y: 14 }, { x: 21.5, y: 45 }], 8.6, 0.76, 0.95),
        wr('wr-4v-3', 'SEAM', [{ x: 35.0, y: 0 }, { x: 35.0, y: 14 }, { x: 31.5, y: 45 }], 8.6, 0.76, 0.95),
        wr('wr-4v-4', 'GO', [{ x: 46.0, y: 0 }, { x: 46.0, y: 45 }], 8.7, 0.74, 0.94),
      ],
    },
    {
      id: '4wr-all-curls',
      formation: '4WR',
      name: 'ALL CURLS & SEAM',
      receivers: [
        wr('wr-ac-1', 'CURL', [{ x: 7.5, y: 0 }, { x: 7.5, y: 14 }, { x: 10.0, y: 11.5 }], 8.2, 0.84, 0.96),
        wr('wr-ac-2', 'OUT', [{ x: 18.5, y: 0 }, { x: 18.5, y: 9 }, { x: LEFT_SIDE + 2, y: 9 }], 8.1, 0.83, 0.96),
        wr('wr-ac-3', 'SEAM', [{ x: 34.5, y: 0 }, { x: 34.5, y: 44 }], 8.6, 0.75, 0.94),
        wr('wr-ac-4', 'CURL', [{ x: 45.5, y: 0 }, { x: 45.5, y: 14 }, { x: 43.0, y: 11.5 }], 8.2, 0.84, 0.96),
      ],
    },
    {
      id: '4wr-double-smash',
      formation: '4WR',
      name: 'DOUBLE SMASH',
      receivers: [
        wr('wr-ds-1', 'HITCH', [{ x: 7.5, y: 0 }, { x: 7.5, y: 8 }, { x: 9.0, y: 6.5 }], 8.1, 0.85, 0.96),
        wr('wr-ds-2', 'CORNER', [{ x: 18.5, y: 0 }, { x: 18.5, y: 14 }, { x: LEFT_SIDE + 1, y: 31 }], 8.5, 0.78, 0.95),
        wr('wr-ds-3', 'CORNER', [{ x: 34.5, y: 0 }, { x: 34.5, y: 14 }, { x: RIGHT_SIDE - 1, y: 31 }], 8.5, 0.78, 0.95),
        wr('wr-ds-4', 'HITCH', [{ x: 45.5, y: 0 }, { x: 45.5, y: 8 }, { x: 44.0, y: 6.5 }], 8.1, 0.85, 0.96),
      ],
    },
    {
      id: '4wr-trips-left-dagger',
      formation: '4WR',
      name: 'TRIPS LEFT DAGGER',
      receivers: [
        wr('wr-tld-1', 'GO', [{ x: 7.0, y: 0 }, { x: 7.0, y: 45 }], 8.7, 0.74, 0.94),
        wr('wr-tld-2', 'DIG', [{ x: 14.0, y: 0 }, { x: 14.0, y: 16 }, { x: 39.0, y: 16 }], 8.3, 0.79, 0.95),
        wr('wr-tld-3', 'DRAG', [{ x: 21.0, y: 0 }, { x: 21.0, y: 6 }, { x: RIGHT_SIDE - 2, y: 8 }], 8.2, 0.84, 0.96),
        wr('wr-tld-4', 'POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 15 }, { x: 27.0, y: 44 }], 8.6, 0.76, 0.94),
      ],
    },
    {
      id: '4wr-double-slants',
      formation: '4WR',
      name: 'SPREAD SLANTS',
      receivers: [
        wr('wr-ss-1', 'SLANT', [{ x: 7.5, y: 0 }, { x: 7.5, y: 6 }, { x: 30.0, y: 22 }], 8.3, 0.83, 0.95),
        wr('wr-ss-2', 'OUT', [{ x: 18.5, y: 0 }, { x: 18.5, y: 10 }, { x: LEFT_SIDE + 1, y: 10 }], 8.1, 0.83, 0.96),
        wr('wr-ss-3', 'WHEEL', [{ x: 34.5, y: 0 }, { x: 34.5, y: 5 }, { x: 43.0, y: 11 }, { x: 43.0, y: 44 }], 8.6, 0.77, 0.94),
        wr('wr-ss-4', 'SLANT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 6 }, { x: 22.0, y: 23 }], 8.3, 0.83, 0.95),
      ],
    },
    {
      id: '4wr-air-raid-mesh',
      formation: '4WR',
      name: 'AIR RAID MESH',
      receivers: [
        wr('wr-arm-1', 'CORNER', [{ x: 7.5, y: 0 }, { x: 7.5, y: 15 }, { x: LEFT_SIDE + 1, y: 33 }], 8.5, 0.78, 0.95),
        wr('wr-arm-2', 'MESH', [{ x: 18.0, y: 0 }, { x: 18.0, y: 6 }, { x: RIGHT_SIDE - 1, y: 8.5 }], 8.2, 0.84, 0.96),
        wr('wr-arm-3', 'MESH', [{ x: 35.0, y: 0 }, { x: 35.0, y: 8 }, { x: LEFT_SIDE + 1, y: 10.5 }], 8.2, 0.84, 0.96),
        wr('wr-arm-4', 'POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 14 }, { x: 27.5, y: 44 }], 8.6, 0.76, 0.94),
      ],
    },
    {
      id: '4wr-trips-left-flood',
      formation: '4WR',
      name: 'TRIPS LEFT FLOOD',
      receivers: [
        wr('wr-tlf-flat', 'QUICK OUT', [{ x: 7.5, y: 0 }, { x: 7.5, y: 6 }, { x: LEFT_SIDE, y: 6 }], 8.1, 0.85, 0.96),
        wr('wr-tlf-out', 'DEEP OUT', [{ x: 14.0, y: 0 }, { x: 14.0, y: 18 }, { x: LEFT_SIDE, y: 18 }], 8.2, 0.79, 0.96),
        wr('wr-tlf-go', 'GO', [{ x: 20.5, y: 0 }, { x: 20.5, y: 55 }], 8.7, 0.74, 0.94),
        wr('wr-tlf-post', 'POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 15 }, { x: 26.5, y: 55 }], 8.6, 0.76, 0.94),
      ],
    },
    {
      id: '4wr-hitch-and-go',
      formation: '4WR',
      name: 'HITCH & GO',
      receivers: [
        wr('wr-hg-1', 'HITCH & GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 10 }, { x: 8.5, y: 8.5 }, { x: 8.5, y: 55 }], 8.7, 0.79, 0.94),
        wr('wr-hg-2', 'SHALLOW', [{ x: 18.5, y: 0 }, { x: 18.5, y: 5.5 }, { x: RIGHT_SIDE - 2, y: 7.5 }], 8.2, 0.84, 0.96),
        wr('wr-hg-3', 'DIG', [{ x: 34.5, y: 0 }, { x: 34.5, y: 15 }, { x: 12.0, y: 15 }], 8.3, 0.80, 0.95),
        wr('wr-hg-4', 'HITCH & GO', [{ x: 45.5, y: 0 }, { x: 45.5, y: 10 }, { x: 44.5, y: 8.5 }, { x: 44.5, y: 55 }], 8.7, 0.79, 0.94),
      ],
    },
    {
      id: '4wr-double-wheels',
      formation: '4WR',
      name: 'DOUBLE WHEELS',
      receivers: [
        wr('wr-dw-1', 'POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 15 }, { x: 23.5, y: 55 }], 8.6, 0.76, 0.94),
        wr('wr-dw-2', 'WHEEL', [{ x: 18.5, y: 0 }, { x: 18.5, y: 5 }, { x: 10.0, y: 11 }, { x: 10.0, y: 55 }], 8.7, 0.77, 0.94),
        wr('wr-dw-3', 'WHEEL', [{ x: 34.5, y: 0 }, { x: 34.5, y: 5 }, { x: 43.0, y: 11 }, { x: 43.0, y: 55 }], 8.7, 0.77, 0.94),
        wr('wr-dw-4', 'POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 15 }, { x: 29.5, y: 55 }], 8.6, 0.76, 0.94),
      ],
    },
    {
      id: '4wr-hail-mary',
      formation: '4WR',
      name: '50-YARD HAIL MARY',
      receivers: [
        wr('wr-hm-1', 'DEEP POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 18 }, { x: 25.0, y: 55 }], 8.8, 0.74, 0.94),
        wr('wr-hm-2', 'DEEP SEAM', [{ x: 32.5, y: 0 }, { x: 32.5, y: 16 }, { x: 29.0, y: 55 }], 8.8, 0.74, 0.94),
        wr('wr-hm-3', 'DEEP GO', [{ x: 39.0, y: 0 }, { x: 39.0, y: 55 }], 8.8, 0.74, 0.94),
        wr('wr-hm-4', 'DEEP FADE', [{ x: 46.0, y: 0 }, { x: 46.0, y: 14 }, { x: RIGHT_SIDE, y: 55 }], 8.8, 0.74, 0.94),
      ],
    },
    {
      id: '4wr-all-hitches',
      formation: '4WR',
      name: 'QUICK ALL HITCHES',
      receivers: [
        wr('wr-ah-1', 'HITCH', [{ x: 7.5, y: 0 }, { x: 7.5, y: 7 }, { x: 9.0, y: 6 }], 8.2, 0.88, 0.97),
        wr('wr-ah-2', 'MID SIT', [{ x: 19.0, y: 0 }, { x: 19.0, y: 10 }, { x: 21.0, y: 9 }], 8.1, 0.86, 0.97),
        wr('wr-ah-3', 'MID SIT', [{ x: 34.0, y: 0 }, { x: 34.0, y: 10 }, { x: 32.0, y: 9 }], 8.1, 0.86, 0.97),
        wr('wr-ah-4', 'HITCH', [{ x: 45.5, y: 0 }, { x: 45.5, y: 7 }, { x: 44.0, y: 6 }], 8.2, 0.88, 0.97),
      ],
    },
    {
      id: '4wr-double-slants-flats',
      formation: '4WR',
      name: 'DOUBLE SLANTS & FLATS',
      receivers: [
        wr('wr-dsf-1', 'SLANT', [{ x: 7.5, y: 0 }, { x: 7.5, y: 5 }, { x: 24.5, y: 14 }], 8.3, 0.86, 0.96),
        wr('wr-dsf-2', 'FLAT', [{ x: 18.0, y: 0 }, { x: 18.0, y: 4 }, { x: LEFT_SIDE + 1.5, y: 5 }], 8.2, 0.88, 0.97),
        wr('wr-dsf-3', 'FLAT', [{ x: 35.0, y: 0 }, { x: 35.0, y: 4 }, { x: RIGHT_SIDE - 1.5, y: 5 }], 8.2, 0.88, 0.97),
        wr('wr-dsf-4', 'SLANT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 5 }, { x: 28.5, y: 14 }], 8.3, 0.86, 0.96),
      ],
    },
    {
      id: '4wr-mid-cross-curls',
      formation: '4WR',
      name: 'MID CROSS & CURLS',
      receivers: [
        wr('wr-mcc-1', 'CURL', [{ x: 7.5, y: 0 }, { x: 7.5, y: 12 }, { x: 10.0, y: 10 }], 8.1, 0.85, 0.97),
        wr('wr-mcc-2', 'CROSS', [{ x: 18.5, y: 0 }, { x: 18.5, y: 8 }, { x: 41.0, y: 10 }], 8.3, 0.84, 0.96),
        wr('wr-mcc-3', 'MID DIG', [{ x: 34.5, y: 0 }, { x: 34.5, y: 13.5 }, { x: 12.0, y: 13.5 }], 8.3, 0.82, 0.96),
        wr('wr-mcc-4', 'CURL', [{ x: 45.5, y: 0 }, { x: 45.5, y: 12 }, { x: 43.0, y: 10 }], 8.1, 0.85, 0.97),
      ],
    },
    {
      id: '4wr-spread-bench',
      formation: '4WR',
      name: 'SPREAD BENCH',
      receivers: [
        wr('wr-sb-1', 'MID OUT', [{ x: 10.0, y: 0 }, { x: 10.0, y: 12 }, { x: LEFT_SIDE + 1, y: 12 }], 8.2, 0.84, 0.96),
        wr('wr-sb-2', 'WHIP', [{ x: 19.0, y: 0 }, { x: 19.0, y: 5.5 }, { x: 23.0, y: 7 }, { x: 11.5, y: 7.5 }], 8.2, 0.88, 0.97),
        wr('wr-sb-3', 'WHIP', [{ x: 34.0, y: 0 }, { x: 34.0, y: 5.5 }, { x: 30.0, y: 7 }, { x: 41.5, y: 7.5 }], 8.2, 0.88, 0.97),
        wr('wr-sb-4', 'MID OUT', [{ x: 43.0, y: 0 }, { x: 43.0, y: 12 }, { x: RIGHT_SIDE - 1, y: 12 }], 8.2, 0.84, 0.96),
      ],
    },
    {
      id: '4wr-shallow-cross-post',
      formation: '4WR',
      name: 'SHALLOW CROSS & POST',
      receivers: [
        wr('wr-scp-1', 'POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 15 }, { x: 25.5, y: 45 }], 8.6, 0.76, 0.94),
        wr('wr-scp-2', 'SHALLOW', [{ x: 18.5, y: 0 }, { x: 18.5, y: 5.5 }, { x: RIGHT_SIDE - 2, y: 7.5 }], 8.2, 0.85, 0.96),
        wr('wr-scp-3', 'MID DIG', [{ x: 34.5, y: 0 }, { x: 34.5, y: 14 }, { x: 12.0, y: 14 }], 8.3, 0.81, 0.96),
        wr('wr-scp-4', 'GO', [{ x: 45.5, y: 0 }, { x: 45.5, y: 45 }], 8.7, 0.74, 0.94),
      ],
    },
    {
      id: '4wr-trips-smash-right',
      formation: '4WR',
      name: 'TRIPS SMASH RIGHT',
      receivers: [
        wr('wr-tsr-1', 'BACK SLANT', [{ x: 7.5, y: 0 }, { x: 7.5, y: 6 }, { x: 26.0, y: 20 }], 8.3, 0.84, 0.96),
        wr('wr-tsr-2', 'CORNER', [{ x: 33.0, y: 0 }, { x: 33.0, y: 14 }, { x: RIGHT_SIDE - 1, y: 31 }], 8.5, 0.78, 0.95),
        wr('wr-tsr-3', 'SNAG', [{ x: 39.5, y: 0 }, { x: 39.5, y: 7.5 }, { x: 35.0, y: 8.5 }], 8.1, 0.87, 0.97),
        wr('wr-tsr-4', 'FADE', [{ x: 46.0, y: 0 }, { x: 46.0, y: 10 }, { x: RIGHT_SIDE - 1, y: 45 }], 8.7, 0.75, 0.94),
      ],
    },
    {
      id: '4wr-switch-verts',
      formation: '4WR',
      name: 'SWITCH VERTICALS',
      receivers: [
        wr('wr-swv-1', 'SWITCH SEAM', [{ x: 7.5, y: 0 }, { x: 16.5, y: 8 }, { x: 18.5, y: 45 }], 8.7, 0.77, 0.94),
        wr('wr-swv-2', 'SWITCH FADE', [{ x: 18.5, y: 0 }, { x: 9.5, y: 9 }, { x: LEFT_SIDE + 2, y: 45 }], 8.7, 0.77, 0.94),
        wr('wr-swv-3', 'SWITCH FADE', [{ x: 34.5, y: 0 }, { x: 43.5, y: 9 }, { x: RIGHT_SIDE - 2, y: 45 }], 8.7, 0.77, 0.94),
        wr('wr-swv-4', 'SWITCH SEAM', [{ x: 45.5, y: 0 }, { x: 36.5, y: 8 }, { x: 34.5, y: 45 }], 8.7, 0.77, 0.94),
      ],
    },
    {
      id: '4wr-mills-spread',
      formation: '4WR',
      name: 'SPREAD MILLS',
      receivers: [
        wr('wr-ms-1', 'DEEP POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 16 }, { x: 27.0, y: 45 }], 8.7, 0.76, 0.94),
        wr('wr-ms-2', 'DIG', [{ x: 18.5, y: 0 }, { x: 18.5, y: 14 }, { x: 40.0, y: 14 }], 8.3, 0.80, 0.95),
        wr('wr-ms-3', 'SHALLOW', [{ x: 34.5, y: 0 }, { x: 34.5, y: 6 }, { x: 11.0, y: 8 }], 8.2, 0.85, 0.96),
        wr('wr-ms-4', 'COMEBACK', [{ x: 45.5, y: 0 }, { x: 45.5, y: 21 }, { x: RIGHT_SIDE - 1.5, y: 16.5 }], 8.4, 0.81, 0.96),
      ],
    },
    {
      id: '4wr-slot-wheel-comeback',
      formation: '4WR',
      name: 'SLOT WHEEL & SEAM',
      receivers: [
        wr('wr-swc-1', 'SLANT', [{ x: 7.5, y: 0 }, { x: 7.5, y: 6 }, { x: 25.0, y: 18 }], 8.3, 0.84, 0.96),
        wr('wr-swc-2', 'WHEEL', [{ x: 18.5, y: 0 }, { x: 18.5, y: 5 }, { x: 9.5, y: 11 }, { x: 9.5, y: 45 }], 8.7, 0.77, 0.94),
        wr('wr-swc-3', 'SEAM', [{ x: 34.5, y: 0 }, { x: 34.5, y: 45 }], 8.6, 0.75, 0.94),
        wr('wr-swc-4', 'COMEBACK', [{ x: 45.5, y: 0 }, { x: 45.5, y: 20 }, { x: RIGHT_SIDE - 1.5, y: 16 }], 8.4, 0.81, 0.96),
      ],
    },
    {
      id: '4wr-levels-right',
      formation: '4WR',
      name: 'SPREAD LEVELS RIGHT',
      receivers: [
        wr('wr-lr-1', 'SHALLOW IN', [{ x: 7.5, y: 0 }, { x: 7.5, y: 6 }, { x: 39.0, y: 7 }], 8.2, 0.85, 0.96),
        wr('wr-lr-2', 'MID DIG', [{ x: 18.5, y: 0 }, { x: 18.5, y: 13 }, { x: 43.0, y: 13 }], 8.3, 0.81, 0.96),
        wr('wr-lr-3', 'DEEP OUT', [{ x: 34.5, y: 0 }, { x: 34.5, y: 17 }, { x: RIGHT_SIDE - 1, y: 17 }], 8.3, 0.79, 0.95),
        wr('wr-lr-4', 'CLEAR GO', [{ x: 45.5, y: 0 }, { x: 45.5, y: 45 }], 8.7, 0.74, 0.94),
      ],
    },
    {
      id: '4wr-stick-spacing',
      formation: '4WR',
      name: 'SPREAD STICK',
      receivers: [
        wr('wr-stk-1', 'HITCH', [{ x: 7.5, y: 0 }, { x: 7.5, y: 7 }, { x: 9.0, y: 6 }], 8.1, 0.87, 0.97),
        wr('wr-stk-2', 'QUICK OUT', [{ x: 18.5, y: 0 }, { x: 18.5, y: 6.5 }, { x: LEFT_SIDE + 1.5, y: 6.5 }], 8.2, 0.86, 0.97),
        wr('wr-stk-3', 'STICK', [{ x: 34.5, y: 0 }, { x: 34.5, y: 7 }, { x: 37.5, y: 7.5 }], 8.1, 0.87, 0.97),
        wr('wr-stk-4', 'FADE', [{ x: 45.5, y: 0 }, { x: 45.5, y: 10 }, { x: RIGHT_SIDE - 1, y: 45 }], 8.7, 0.75, 0.94),
      ],
    },
    {
      id: '4wr-double-dig-fades',
      formation: '4WR',
      name: 'DOUBLE DIG & FADES',
      receivers: [
        wr('wr-ddf-1', 'FADE', [{ x: 7.5, y: 0 }, { x: 7.5, y: 12 }, { x: LEFT_SIDE + 1, y: 45 }], 8.7, 0.75, 0.94),
        wr('wr-ddf-2', 'DIG R', [{ x: 18.5, y: 0 }, { x: 18.5, y: 15 }, { x: 40.0, y: 15 }], 8.3, 0.80, 0.96),
        wr('wr-ddf-3', 'DIG L', [{ x: 34.5, y: 0 }, { x: 34.5, y: 11 }, { x: 13.0, y: 11 }], 8.3, 0.82, 0.96),
        wr('wr-ddf-4', 'FADE', [{ x: 45.5, y: 0 }, { x: 45.5, y: 12 }, { x: RIGHT_SIDE - 1, y: 45 }], 8.7, 0.75, 0.94),
      ],
    },

    // =========================================================================
    // 2 WR • 2 TE (24 plays)
    // =========================================================================
    {
      id: '2wr2te-twin-seams',
      formation: '2WR_2TE',
      name: 'TWIN TE SEAMS',
      receivers: [
        wr('wr-ts-l', 'GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 45 }], 8.6, 0.75, 0.94),
        te('te-ts-l', 'TE SEAM', [{ x: 19.5, y: 0 }, { x: 19.5, y: 14 }, { x: 22.0, y: 44 }], 7.5, 0.70, 0.98),
        te('te-ts-r', 'TE SEAM', [{ x: 33.5, y: 0 }, { x: 33.5, y: 14 }, { x: 31.0, y: 44 }], 7.5, 0.70, 0.98),
        wr('wr-ts-r', 'OUT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 12 }, { x: RIGHT_SIDE, y: 12 }], 8.2, 0.80, 0.96),
      ],
    },
    {
      id: '2wr2te-heavy-mesh',
      formation: '2WR_2TE',
      name: 'HEAVY TE MESH',
      receivers: [
        wr('wr-hm-l', 'POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 15 }, { x: 25.5, y: 44 }], 8.6, 0.76, 0.94),
        te('te-hm-l', 'TE DRAG', [{ x: 19.5, y: 0 }, { x: 19.5, y: 6 }, { x: RIGHT_SIDE - 2, y: 8.5 }], 7.3, 0.71, 0.98),
        te('te-hm-r', 'TE DRAG', [{ x: 33.5, y: 0 }, { x: 33.5, y: 8.5 }, { x: LEFT_SIDE + 2, y: 11 }], 7.3, 0.71, 0.98),
        wr('wr-hm-r', 'COMEBACK', [{ x: 45.5, y: 0 }, { x: 45.5, y: 20 }, { x: RIGHT_SIDE - 1.5, y: 16 }], 8.4, 0.80, 0.95),
      ],
    },
    {
      id: '2wr2te-pa-boot-right',
      formation: '2WR_2TE',
      name: 'PA BOOT RIGHT',
      receivers: [
        wr('wr-pb-l', 'DEEP OVER', [{ x: 8.0, y: 0 }, { x: 8.0, y: 11 }, { x: RIGHT_SIDE - 1, y: 24 }], 8.5, 0.78, 0.95),
        te('te-pb-l', 'TE FLAT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 4 }, { x: RIGHT_SIDE - 1, y: 6.5 }], 7.4, 0.72, 0.98),
        te('te-pb-r', 'TE CORNER', [{ x: 33.5, y: 0 }, { x: 33.5, y: 13 }, { x: RIGHT_SIDE - 1, y: 29 }], 7.5, 0.70, 0.98),
        wr('wr-pb-r', 'CLEAR POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 16 }, { x: 29.0, y: 44 }], 8.6, 0.75, 0.94),
      ],
    },
    {
      id: '2wr2te-double-te-corners',
      formation: '2WR_2TE',
      name: 'DOUBLE TE CORNERS',
      receivers: [
        wr('wr-dtc-l', 'HITCH', [{ x: 7.5, y: 0 }, { x: 7.5, y: 9 }, { x: 9.5, y: 7.5 }], 8.2, 0.84, 0.96),
        te('te-dtc-l', 'TE CORNER', [{ x: 19.5, y: 0 }, { x: 19.5, y: 13 }, { x: LEFT_SIDE + 1, y: 29 }], 7.5, 0.71, 0.98),
        te('te-dtc-r', 'TE CORNER', [{ x: 33.5, y: 0 }, { x: 33.5, y: 13 }, { x: RIGHT_SIDE - 1, y: 29 }], 7.5, 0.71, 0.98),
        wr('wr-dtc-r', 'HITCH', [{ x: 45.5, y: 0 }, { x: 45.5, y: 9 }, { x: 43.5, y: 7.5 }], 8.2, 0.84, 0.96),
      ],
    },
    {
      id: '2wr2te-te-levels',
      formation: '2WR_2TE',
      name: 'TE LEVELS',
      receivers: [
        wr('wr-tl-l', 'GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 45 }], 8.7, 0.74, 0.94),
        te('te-tl-1', 'TE DIG', [{ x: 19.5, y: 0 }, { x: 19.5, y: 14 }, { x: 42.0, y: 14 }], 7.4, 0.71, 0.98),
        te('te-tl-2', 'TE OUT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 7 }, { x: RIGHT_SIDE - 1, y: 7 }], 7.4, 0.73, 0.98),
        wr('wr-tl-r', 'POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 15 }, { x: 26.5, y: 44 }], 8.6, 0.76, 0.94),
      ],
    },
    {
      id: '2wr2te-max-yankee',
      formation: '2WR_2TE',
      name: 'HEAVY YANKEE',
      receivers: [
        wr('wr-hy-l', 'POST', [{ x: 8.0, y: 0 }, { x: 8.0, y: 16 }, { x: 28.0, y: 44 }], 8.7, 0.75, 0.94),
        te('te-hy-l', 'TE CHECK', [{ x: 19.5, y: 0 }, { x: 19.5, y: 8 }, { x: 17.0, y: 7.5 }], 7.3, 0.74, 0.98),
        te('te-hy-r', 'TE CROSS', [{ x: 33.5, y: 0 }, { x: 33.5, y: 10 }, { x: LEFT_SIDE + 2, y: 21 }], 7.5, 0.70, 0.98),
        wr('wr-hy-r', 'DEEP CROSS', [{ x: 45.5, y: 0 }, { x: 45.5, y: 12 }, { x: 10.0, y: 29 }], 8.5, 0.78, 0.95),
      ],
    },
    {
      id: '2wr2te-te-scissors',
      formation: '2WR_2TE',
      name: 'TE SCISSORS',
      receivers: [
        wr('wr-tsc-l', 'SLANT', [{ x: 8.0, y: 0 }, { x: 8.0, y: 6 }, { x: 29.0, y: 22 }], 8.3, 0.82, 0.95),
        te('te-tsc-l', 'TE POST', [{ x: 19.5, y: 0 }, { x: 19.5, y: 12 }, { x: 34.0, y: 34 }], 7.5, 0.70, 0.98),
        te('te-tsc-r', 'TE CORNER', [{ x: 33.5, y: 0 }, { x: 33.5, y: 11 }, { x: 14.0, y: 28 }], 7.5, 0.70, 0.98),
        wr('wr-tsc-r', 'OUT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 10 }, { x: RIGHT_SIDE, y: 10 }], 8.2, 0.82, 0.96),
      ],
    },
    {
      id: '2wr2te-redzone-high-low',
      formation: '2WR_2TE',
      name: 'TE HIGH-LOW',
      receivers: [
        wr('wr-hl-l', 'FADE', [{ x: 7.5, y: 0 }, { x: 7.5, y: 10 }, { x: LEFT_SIDE + 1, y: 44 }], 8.6, 0.76, 0.94),
        te('te-hl-l', 'TE STICK', [{ x: 19.5, y: 0 }, { x: 19.5, y: 7 }, { x: 16.5, y: 7.5 }], 7.4, 0.74, 0.98),
        te('te-hl-r', 'TE IN', [{ x: 33.5, y: 0 }, { x: 33.5, y: 13 }, { x: 15.0, y: 13 }], 7.4, 0.71, 0.98),
        wr('wr-hl-r', 'FADE', [{ x: 45.5, y: 0 }, { x: 45.5, y: 10 }, { x: RIGHT_SIDE - 1, y: 44 }], 8.6, 0.76, 0.94),
      ],
    },
    {
      id: '2wr2te-pa-boot-left',
      formation: '2WR_2TE',
      name: 'PA BOOT LEFT',
      receivers: [
        wr('wr-pbl-l', 'CLEAR POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 16 }, { x: 24.5, y: 55 }], 8.6, 0.75, 0.94),
        te('te-pbl-l', 'TE CORNER', [{ x: 19.5, y: 0 }, { x: 19.5, y: 13 }, { x: LEFT_SIDE + 1, y: 30 }], 7.5, 0.70, 0.98),
        te('te-pbl-r', 'TE FLAT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 4 }, { x: LEFT_SIDE + 1, y: 6.5 }], 7.4, 0.72, 0.98),
        wr('wr-pbl-r', 'DEEP OVER', [{ x: 45.5, y: 0 }, { x: 45.5, y: 11 }, { x: LEFT_SIDE + 1, y: 25 }], 8.5, 0.78, 0.95),
      ],
    },
    {
      id: '2wr2te-te-double-moves',
      formation: '2WR_2TE',
      name: 'TE DOUBLE MOVES',
      receivers: [
        wr('wr-tdm-l', 'OUT & UP', [{ x: 7.5, y: 0 }, { x: 7.5, y: 10 }, { x: LEFT_SIDE, y: 10 }, { x: LEFT_SIDE, y: 55 }], 8.7, 0.77, 0.94),
        te('te-tdm-l', 'TE STICK-NOD', [{ x: 19.5, y: 0 }, { x: 19.5, y: 7 }, { x: 16.5, y: 8 }, { x: 16.5, y: 44 }], 7.5, 0.73, 0.98),
        te('te-tdm-r', 'TE DRAG', [{ x: 33.5, y: 0 }, { x: 33.5, y: 6 }, { x: LEFT_SIDE + 2, y: 8 }], 7.3, 0.71, 0.98),
        wr('wr-tdm-r', 'DEEP POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 16 }, { x: 26.5, y: 55 }], 8.7, 0.75, 0.94),
      ],
    },
    {
      id: '2wr2te-power-flood',
      formation: '2WR_2TE',
      name: 'POWER FLOOD',
      receivers: [
        wr('wr-pf-l', 'SLANT', [{ x: 7.5, y: 0 }, { x: 7.5, y: 6 }, { x: 26.0, y: 21 }], 8.3, 0.82, 0.95),
        te('te-pf-l', 'TE DIG', [{ x: 19.5, y: 0 }, { x: 19.5, y: 14 }, { x: 41.0, y: 14 }], 7.4, 0.71, 0.98),
        te('te-pf-r', 'TE FLAT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5 }, { x: RIGHT_SIDE, y: 5 }], 7.4, 0.73, 0.98),
        wr('wr-pf-r', 'DEEP CORNER', [{ x: 45.5, y: 0 }, { x: 45.5, y: 16 }, { x: RIGHT_SIDE - 1, y: 38 }], 8.6, 0.77, 0.95),
      ],
    },
    {
      id: '2wr2te-deep-bomb',
      formation: '2WR_2TE',
      name: 'DEEP BOMB MAX',
      receivers: [
        wr('wr-db-l', 'DEEP FADE', [{ x: 7.5, y: 0 }, { x: 7.5, y: 12 }, { x: LEFT_SIDE + 1, y: 55 }], 8.8, 0.75, 0.94),
        te('te-db-l', 'TE CHECK', [{ x: 19.5, y: 0 }, { x: 19.5, y: 7 }, { x: 22.0, y: 7 }], 7.3, 0.74, 0.98),
        te('te-db-r', 'TE SEAM', [{ x: 33.5, y: 0 }, { x: 33.5, y: 16 }, { x: 30.0, y: 55 }], 7.6, 0.70, 0.98),
        wr('wr-db-r', 'DEEP POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 17 }, { x: 25.0, y: 55 }], 8.8, 0.75, 0.94),
      ],
    },
    {
      id: '2wr2te-twin-stick',
      formation: '2WR_2TE',
      name: 'TWIN TE STICK',
      receivers: [
        wr('wr-tts-l', 'CURL', [{ x: 7.5, y: 0 }, { x: 7.5, y: 11 }, { x: 10.0, y: 9.5 }], 8.2, 0.85, 0.97),
        te('te-tts-l', 'TE STICK', [{ x: 19.5, y: 0 }, { x: 19.5, y: 6.5 }, { x: 16.5, y: 7 }], 7.5, 0.78, 0.98),
        te('te-tts-r', 'TE STICK', [{ x: 33.5, y: 0 }, { x: 33.5, y: 6.5 }, { x: 36.5, y: 7 }], 7.5, 0.78, 0.98),
        wr('wr-tts-r', 'CURL', [{ x: 45.5, y: 0 }, { x: 45.5, y: 11 }, { x: 43.0, y: 9.5 }], 8.2, 0.85, 0.97),
      ],
    },
    {
      id: '2wr2te-heavy-shallow',
      formation: '2WR_2TE',
      name: 'HEAVY SHALLOW CROSS',
      receivers: [
        wr('wr-hsc-l', 'SPEED OUT', [{ x: 9.5, y: 0 }, { x: 9.5, y: 9 }, { x: LEFT_SIDE + 1, y: 9 }], 8.2, 0.86, 0.97),
        te('te-hsc-l', 'TE DRAG', [{ x: 19.5, y: 0 }, { x: 19.5, y: 5 }, { x: 42.0, y: 6.5 }], 7.5, 0.76, 0.98),
        te('te-hsc-r', 'TE DIG', [{ x: 33.5, y: 0 }, { x: 33.5, y: 12.5 }, { x: 14.0, y: 12.5 }], 7.5, 0.74, 0.98),
        wr('wr-hsc-r', 'SPEED OUT', [{ x: 43.5, y: 0 }, { x: 43.5, y: 9 }, { x: RIGHT_SIDE - 1, y: 9 }], 8.2, 0.86, 0.97),
      ],
    },
    {
      id: '2wr2te-bench-slants',
      formation: '2WR_2TE',
      name: 'TE BENCH & SLANTS',
      receivers: [
        wr('wr-tbs-l', 'BENCH OUT', [{ x: 10.5, y: 0 }, { x: 10.5, y: 12 }, { x: LEFT_SIDE + 1, y: 12 }], 8.2, 0.84, 0.96),
        te('te-tbs-l', 'TE SLANT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 5.5 }, { x: 33.0, y: 11 }], 7.5, 0.76, 0.98),
        te('te-tbs-r', 'TE SLANT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 6.5 }, { x: 20.0, y: 12 }], 7.5, 0.76, 0.98),
        wr('wr-tbs-r', 'BENCH OUT', [{ x: 42.5, y: 0 }, { x: 42.5, y: 12 }, { x: RIGHT_SIDE - 1, y: 12 }], 8.2, 0.84, 0.96),
      ],
    },
    {
      id: '2wr2te-mid-mesh-hitches',
      formation: '2WR_2TE',
      name: 'MID MESH & HITCHES',
      receivers: [
        wr('wr-mmh-l', 'HITCH', [{ x: 7.5, y: 0 }, { x: 7.5, y: 8 }, { x: 9.5, y: 7 }], 8.1, 0.87, 0.97),
        te('te-mmh-l', 'TE MESH', [{ x: 19.5, y: 0 }, { x: 19.5, y: 6 }, { x: 40.0, y: 7.5 }], 7.5, 0.76, 0.98),
        te('te-mmh-r', 'TE OVER', [{ x: 33.5, y: 0 }, { x: 33.5, y: 9.5 }, { x: 12.5, y: 11 }], 7.5, 0.75, 0.98),
        wr('wr-mmh-r', 'HITCH', [{ x: 45.5, y: 0 }, { x: 45.5, y: 8 }, { x: 43.5, y: 7 }], 8.1, 0.87, 0.97),
      ],
    },
    {
      id: '2wr2te-y-leak-post',
      formation: '2WR_2TE',
      name: 'Y-LEAK & POST',
      receivers: [
        wr('wr-ylp-l', 'DEEP POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 16 }, { x: 26.5, y: 45 }], 8.7, 0.75, 0.94),
        te('te-ylp-l', 'TE LEAK', [{ x: 19.5, y: 0 }, { x: 19.5, y: 4 }, { x: 41.5, y: 13 }], 7.6, 0.74, 0.98),
        te('te-ylp-r', 'TE SEAM', [{ x: 33.5, y: 0 }, { x: 33.5, y: 45 }], 7.6, 0.70, 0.98),
        wr('wr-ylp-r', 'COMEBACK', [{ x: 45.5, y: 0 }, { x: 45.5, y: 20 }, { x: RIGHT_SIDE - 1.5, y: 16 }], 8.4, 0.80, 0.96),
      ],
    },
    {
      id: '2wr2te-twin-crossers',
      formation: '2WR_2TE',
      name: 'TWIN TE CROSSERS',
      receivers: [
        wr('wr-tc-l', 'CLEAR GO', [{ x: 7.5, y: 0 }, { x: 7.5, y: 45 }], 8.7, 0.74, 0.94),
        te('te-tc-l', 'TE DEEP OVER', [{ x: 19.5, y: 0 }, { x: 19.5, y: 11 }, { x: RIGHT_SIDE - 2, y: 22 }], 7.5, 0.72, 0.98),
        te('te-tc-r', 'TE MID CROSS', [{ x: 33.5, y: 0 }, { x: 33.5, y: 8.5 }, { x: LEFT_SIDE + 2, y: 14 }], 7.5, 0.73, 0.98),
        wr('wr-tc-r', 'SPEED OUT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 9 }, { x: RIGHT_SIDE - 1, y: 9 }], 8.2, 0.84, 0.96),
      ],
    },
    {
      id: '2wr2te-pa-corner-post',
      formation: '2WR_2TE',
      name: 'PA CORNER / POST',
      receivers: [
        wr('wr-pcp-l', 'POST', [{ x: 7.5, y: 0 }, { x: 7.5, y: 15 }, { x: 25.0, y: 45 }], 8.6, 0.76, 0.94),
        te('te-pcp-l', 'TE FLAT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 4.5 }, { x: LEFT_SIDE + 1.5, y: 6 }], 7.4, 0.74, 0.98),
        te('te-pcp-r', 'TE CORNER', [{ x: 33.5, y: 0 }, { x: 33.5, y: 14 }, { x: RIGHT_SIDE - 1, y: 31 }], 7.6, 0.71, 0.98),
        wr('wr-pcp-r', 'SHALLOW', [{ x: 45.5, y: 0 }, { x: 45.5, y: 6 }, { x: 14.0, y: 8 }], 8.2, 0.84, 0.96),
      ],
    },
    {
      id: '2wr2te-te-whip-seam',
      formation: '2WR_2TE',
      name: 'TE WHIP & SEAM',
      receivers: [
        wr('wr-tws-l', 'DEEP DIG', [{ x: 7.5, y: 0 }, { x: 7.5, y: 16 }, { x: 35.0, y: 16 }], 8.4, 0.79, 0.95),
        te('te-tws-l', 'TE WHIP', [{ x: 19.5, y: 0 }, { x: 19.5, y: 6 }, { x: 24.0, y: 7.5 }, { x: 11.0, y: 9 }], 7.5, 0.78, 0.98),
        te('te-tws-r', 'TE SEAM', [{ x: 33.5, y: 0 }, { x: 33.5, y: 14 }, { x: 31.0, y: 45 }], 7.6, 0.70, 0.98),
        wr('wr-tws-r', 'CURL', [{ x: 45.5, y: 0 }, { x: 45.5, y: 13 }, { x: 43.0, y: 11 }], 8.2, 0.85, 0.97),
      ],
    },
    {
      id: '2wr2te-heavy-drive',
      formation: '2WR_2TE',
      name: 'HEAVY DRIVE',
      receivers: [
        wr('wr-hd-l', 'FADE', [{ x: 7.5, y: 0 }, { x: 7.5, y: 10 }, { x: LEFT_SIDE + 1, y: 45 }], 8.6, 0.75, 0.94),
        te('te-hd-l', 'TE DRAG', [{ x: 19.5, y: 0 }, { x: 19.5, y: 5 }, { x: RIGHT_SIDE - 2, y: 7 }], 7.4, 0.74, 0.98),
        te('te-hd-r', 'TE DIG', [{ x: 33.5, y: 0 }, { x: 33.5, y: 13 }, { x: 13.0, y: 13 }], 7.5, 0.72, 0.98),
        wr('wr-hd-r', 'HITCH', [{ x: 45.5, y: 0 }, { x: 45.5, y: 9 }, { x: 43.5, y: 7.5 }], 8.1, 0.86, 0.97),
      ],
    },
    {
      id: '2wr2te-double-out-seam',
      formation: '2WR_2TE',
      name: 'DOUBLE OUT & TE SEAM',
      receivers: [
        wr('wr-dos-l', 'DEEP OUT', [{ x: 9.0, y: 0 }, { x: 9.0, y: 15 }, { x: LEFT_SIDE + 1, y: 15 }], 8.3, 0.81, 0.96),
        te('te-dos-l', 'TE SEAM', [{ x: 19.5, y: 0 }, { x: 19.5, y: 14 }, { x: 22.0, y: 45 }], 7.6, 0.71, 0.98),
        te('te-dos-r', 'TE FLAT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5.5 }, { x: RIGHT_SIDE - 1, y: 6.5 }], 7.4, 0.74, 0.98),
        wr('wr-dos-r', 'DEEP POST', [{ x: 45.5, y: 0 }, { x: 45.5, y: 16 }, { x: 28.0, y: 45 }], 8.7, 0.75, 0.94),
      ],
    },
    {
      id: '2wr2te-te-wheel-dig',
      formation: '2WR_2TE',
      name: 'TE WHEEL & DIG',
      receivers: [
        wr('wr-twd-l', 'MID DIG', [{ x: 7.5, y: 0 }, { x: 7.5, y: 14 }, { x: 32.0, y: 14 }], 8.3, 0.80, 0.96),
        te('te-twd-l', 'TE WHEEL', [{ x: 19.5, y: 0 }, { x: 19.5, y: 4 }, { x: 11.0, y: 10 }, { x: 11.0, y: 44 }], 7.6, 0.73, 0.98),
        te('te-twd-r', 'TE STICK', [{ x: 33.5, y: 0 }, { x: 33.5, y: 7 }, { x: 36.5, y: 7.5 }], 7.4, 0.76, 0.98),
        wr('wr-twd-r', 'FADE', [{ x: 45.5, y: 0 }, { x: 45.5, y: 10 }, { x: RIGHT_SIDE - 1, y: 45 }], 8.7, 0.75, 0.94),
      ],
    },
    {
      id: '2wr2te-heavy-flood-left',
      formation: '2WR_2TE',
      name: 'HEAVY FLOOD LEFT',
      receivers: [
        wr('wr-hfl-l', 'CORNER', [{ x: 7.5, y: 0 }, { x: 7.5, y: 15 }, { x: LEFT_SIDE + 1, y: 33 }], 8.5, 0.78, 0.95),
        te('te-hfl-l', 'TE FLAT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 5 }, { x: LEFT_SIDE + 1.5, y: 6 }], 7.4, 0.74, 0.98),
        te('te-hfl-r', 'TE MID CROSS', [{ x: 33.5, y: 0 }, { x: 33.5, y: 11 }, { x: LEFT_SIDE + 2, y: 16 }], 7.5, 0.72, 0.98),
        wr('wr-hfl-r', 'BACK SLANT', [{ x: 45.5, y: 0 }, { x: 45.5, y: 6 }, { x: 26.0, y: 19 }], 8.3, 0.83, 0.96),
      ],
    },

    // =========================================================================
    // GOAL LINE / SHORT YARDAGE (16 plays — used inside the 5, 2-PT, & short yardage)
    // =========================================================================
    {
      id: 'gl-slant-flat',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL SLANT / FLAT',
      receivers: [
        wr('gl-sf-l', 'QUICK SLANT', [{ x: 8.5, y: 0 }, { x: 8.5, y: 3.0 }, { x: 26.0, y: 9.0 }], 8.3, 0.88, 0.97),
        te('gl-sf-te', 'TE FLAT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 2.0 }, { x: LEFT_SIDE + 1.5, y: 4.5 }], 7.6, 0.82, 0.98),
        wr('gl-sf-r', 'PYLON FADE', [{ x: 44.5, y: 0 }, { x: 44.5, y: 4.0 }, { x: RIGHT_SIDE - 1.0, y: 11.0 }], 8.5, 0.82, 0.96),
      ],
    },
    {
      id: 'gl-mesh-rub',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL MESH RUB',
      receivers: [
        wr('gl-mr-l', 'MESH L', [{ x: 11.0, y: 0 }, { x: 11.0, y: 3.0 }, { x: 42.0, y: 4.5 }], 8.3, 0.88, 0.97),
        wr('gl-mr-r', 'MESH R', [{ x: 42.0, y: 0 }, { x: 42.0, y: 4.5 }, { x: 11.0, y: 5.5 }], 8.3, 0.88, 0.97),
        te('gl-mr-te', 'TE STICK', [{ x: 33.5, y: 0 }, { x: 33.5, y: 6.0 }, { x: 35.5, y: 5.5 }], 7.5, 0.80, 0.98),
        wr('gl-mr-cor', 'BACK CORNER', [{ x: 7.5, y: 0 }, { x: 7.5, y: 5.0 }, { x: LEFT_SIDE + 1.0, y: 10.5 }], 8.4, 0.83, 0.96),
      ],
    },
    {
      id: 'gl-fade-out',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL FADE / SPEED OUT',
      receivers: [
        wr('gl-fo-l', 'BACK FADE', [{ x: 8.0, y: 0 }, { x: 8.0, y: 4.0 }, { x: LEFT_SIDE + 1.0, y: 11.0 }], 8.6, 0.82, 0.96),
        wr('gl-fo-s', 'SPEED OUT', [{ x: 18.5, y: 0 }, { x: 18.5, y: 3.5 }, { x: LEFT_SIDE + 1.5, y: 4.0 }], 8.3, 0.90, 0.97),
        te('gl-fo-te', 'TE SIT', [{ x: 33.0, y: 0 }, { x: 33.0, y: 5.5 }, { x: 28.0, y: 6.5 }], 7.5, 0.80, 0.98),
        wr('gl-fo-r', 'IN SLANT', [{ x: 44.5, y: 0 }, { x: 44.5, y: 3.0 }, { x: 29.0, y: 8.5 }], 8.3, 0.88, 0.97),
      ],
    },
    {
      id: 'gl-whip-stick',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL WHIP / STICK',
      receivers: [
        wr('gl-ws-l', 'WHIP OUT', [{ x: 14.0, y: 0 }, { x: 14.0, y: 3.5 }, { x: 18.5, y: 4.5 }, { x: LEFT_SIDE + 1.5, y: 5.5 }], 8.2, 0.92, 0.97),
        te('gl-ws-te', 'TE CORNER', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5.5 }, { x: RIGHT_SIDE - 1.5, y: 10.5 }], 7.6, 0.80, 0.98),
        wr('gl-ws-r', 'QUICK FLAT', [{ x: 44.5, y: 0 }, { x: 44.5, y: 2.5 }, { x: RIGHT_SIDE - 1.0, y: 3.5 }], 8.2, 0.88, 0.97),
      ],
    },
    {
      id: 'gl-bunch-pick',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL BUNCH PICK',
      receivers: [
        wr('gl-bp-l', 'BACKSIDE SLANT', [{ x: 8.0, y: 0 }, { x: 8.0, y: 3.0 }, { x: 23.0, y: 8.0 }], 8.3, 0.88, 0.97),
        wr('gl-bp-in', 'POINT SLANT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 3.0 }, { x: 21.0, y: 7.0 }], 8.3, 0.88, 0.97),
        wr('gl-bp-mid', 'CORNER PYLON', [{ x: 38.5, y: 0 }, { x: 38.5, y: 5.0 }, { x: RIGHT_SIDE - 1.0, y: 10.5 }], 8.5, 0.84, 0.96),
        wr('gl-bp-out', 'WHEEL FLAT', [{ x: 44.0, y: 0 }, { x: 44.0, y: 2.0 }, { x: RIGHT_SIDE - 1.0, y: 3.5 }, { x: RIGHT_SIDE - 1.0, y: 9.5 }], 8.3, 0.88, 0.97),
      ],
    },
    {
      id: 'gl-double-slant',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL DOUBLE SLANT',
      receivers: [
        wr('gl-ds-l1', 'OUTER SLANT', [{ x: 8.0, y: 0 }, { x: 8.0, y: 3.0 }, { x: 22.0, y: 8.0 }], 8.3, 0.88, 0.97),
        wr('gl-ds-l2', 'SLOT FLAT', [{ x: 17.5, y: 0 }, { x: 17.5, y: 2.5 }, { x: LEFT_SIDE + 1.5, y: 4.5 }], 8.2, 0.89, 0.97),
        wr('gl-ds-r2', 'SLOT FLAT R', [{ x: 35.5, y: 0 }, { x: 35.5, y: 2.5 }, { x: RIGHT_SIDE - 1.5, y: 4.5 }], 8.2, 0.89, 0.97),
        wr('gl-ds-r1', 'OUTER SLANT R', [{ x: 45.0, y: 0 }, { x: 45.0, y: 3.0 }, { x: 31.0, y: 8.0 }], 8.3, 0.88, 0.97),
      ],
    },
    {
      id: 'gl-te-leak',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL TE LEAK',
      receivers: [
        wr('gl-tl-l', 'QUICK HITCH', [{ x: 8.5, y: 0 }, { x: 8.5, y: 5.5 }, { x: 10.5, y: 4.5 }], 8.1, 0.88, 0.97),
        te('gl-tl-te1', 'TE LEAK', [{ x: 19.5, y: 0 }, { x: 19.5, y: 2.5 }, { x: 41.0, y: 5.0 }], 7.7, 0.82, 0.98),
        te('gl-tl-te2', 'TE POST', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5.0 }, { x: 26.5, y: 10.5 }], 7.6, 0.80, 0.98),
        wr('gl-tl-r', 'CORNER FADE', [{ x: 45.0, y: 0 }, { x: 45.0, y: 4.5 }, { x: RIGHT_SIDE - 1.0, y: 10.5 }], 8.5, 0.83, 0.96),
      ],
    },
    {
      id: 'gl-pivot-corner',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL PIVOT / CORNER',
      receivers: [
        wr('gl-pc-l', 'PIVOT OUT', [{ x: 15.0, y: 0 }, { x: 15.0, y: 4.0 }, { x: 20.0, y: 5.0 }, { x: LEFT_SIDE + 2.0, y: 6.0 }], 8.2, 0.91, 0.97),
        wr('gl-pc-r', 'PYLON CORNER', [{ x: 38.0, y: 0 }, { x: 38.0, y: 5.0 }, { x: RIGHT_SIDE - 1.0, y: 10.5 }], 8.5, 0.84, 0.96),
        te('gl-pc-te', 'TE DRAG', [{ x: 33.0, y: 0 }, { x: 33.0, y: 2.5 }, { x: 12.0, y: 4.5 }], 7.5, 0.82, 0.98),
      ],
    },
    {
      id: 'gl-out-up-flat',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL OUT & FLAT',
      receivers: [
        wr('gl-ouf-l', 'SPEED OUT', [{ x: 12.0, y: 0 }, { x: 12.0, y: 4.5 }, { x: LEFT_SIDE + 1.5, y: 4.5 }], 8.3, 0.90, 0.97),
        te('gl-ouf-te', 'TE FLAT R', [{ x: 33.5, y: 0 }, { x: 33.5, y: 2.0 }, { x: RIGHT_SIDE - 1.5, y: 4.0 }], 7.6, 0.82, 0.98),
        wr('gl-ouf-r', 'PYLON FADE', [{ x: 45.0, y: 0 }, { x: 45.0, y: 4.5 }, { x: RIGHT_SIDE - 1.0, y: 11.0 }], 8.5, 0.82, 0.96),
      ],
    },
    {
      id: 'gl-stick-fade',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL STICK & FADE',
      receivers: [
        wr('gl-stf-l', 'PYLON FADE', [{ x: 8.0, y: 0 }, { x: 8.0, y: 4.0 }, { x: LEFT_SIDE + 1.0, y: 11.0 }], 8.5, 0.82, 0.96),
        te('gl-stf-te1', 'TE STICK', [{ x: 19.5, y: 0 }, { x: 19.5, y: 5.0 }, { x: 16.5, y: 5.5 }], 7.5, 0.82, 0.98),
        te('gl-stf-te2', 'TE DRAG', [{ x: 33.5, y: 0 }, { x: 33.5, y: 3.0 }, { x: 14.0, y: 4.5 }], 7.5, 0.82, 0.98),
        wr('gl-stf-r', 'QUICK HITCH', [{ x: 45.0, y: 0 }, { x: 45.0, y: 5.5 }, { x: 43.0, y: 4.5 }], 8.2, 0.88, 0.97),
      ],
    },
    {
      id: 'gl-rub-wheel',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL RUB WHEEL',
      receivers: [
        wr('gl-rw-l', 'RUB SLANT', [{ x: 8.5, y: 0 }, { x: 8.5, y: 3.0 }, { x: 24.0, y: 8.0 }], 8.3, 0.88, 0.97),
        wr('gl-rw-whl', 'WHEEL L', [{ x: 17.5, y: 0 }, { x: 17.5, y: 2.0 }, { x: LEFT_SIDE + 1.5, y: 4.0 }, { x: LEFT_SIDE + 1.5, y: 10.0 }], 8.4, 0.88, 0.97),
        te('gl-rw-te', 'TE SIT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 6.0 }, { x: 29.0, y: 6.0 }], 7.5, 0.80, 0.98),
        wr('gl-rw-r', 'BACK FADE', [{ x: 45.0, y: 0 }, { x: 45.0, y: 4.5 }, { x: RIGHT_SIDE - 1.0, y: 11.0 }], 8.5, 0.82, 0.96),
      ],
    },
    {
      id: 'gl-twin-te-corner',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL TWIN TE CORNERS',
      receivers: [
        wr('gl-ttc-l', 'QUICK HITCH', [{ x: 8.0, y: 0 }, { x: 8.0, y: 5.0 }, { x: 9.5, y: 4.0 }], 8.2, 0.88, 0.97),
        te('gl-ttc-te1', 'TE CORNER L', [{ x: 19.5, y: 0 }, { x: 19.5, y: 5.0 }, { x: LEFT_SIDE + 1.5, y: 10.5 }], 7.6, 0.80, 0.98),
        te('gl-ttc-te2', 'TE CORNER R', [{ x: 33.5, y: 0 }, { x: 33.5, y: 5.0 }, { x: RIGHT_SIDE - 1.5, y: 10.5 }], 7.6, 0.80, 0.98),
        wr('gl-ttc-r', 'QUICK HITCH', [{ x: 45.0, y: 0 }, { x: 45.0, y: 5.0 }, { x: 43.5, y: 4.0 }], 8.2, 0.88, 0.97),
      ],
    },
    {
      id: 'gl-cross-pylon',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL CROSS & PYLON',
      receivers: [
        wr('gl-cp-l', 'SHALLOW R', [{ x: 9.5, y: 0 }, { x: 9.5, y: 3.0 }, { x: 40.0, y: 5.0 }], 8.3, 0.88, 0.97),
        te('gl-cp-te', 'TE POST', [{ x: 20.0, y: 0 }, { x: 20.0, y: 5.0 }, { x: 27.5, y: 10.5 }], 7.6, 0.80, 0.98),
        wr('gl-cp-r', 'PYLON CORNER', [{ x: 42.0, y: 0 }, { x: 42.0, y: 5.0 }, { x: RIGHT_SIDE - 1.0, y: 10.5 }], 8.5, 0.84, 0.96),
      ],
    },
    {
      id: 'gl-spacing-quick',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL QUICK SPACING',
      receivers: [
        wr('gl-sq-l', 'HITCH', [{ x: 8.0, y: 0 }, { x: 8.0, y: 5.0 }, { x: 9.5, y: 4.0 }], 8.2, 0.89, 0.97),
        wr('gl-sq-snag', 'SNAG', [{ x: 18.0, y: 0 }, { x: 18.0, y: 4.5 }, { x: 22.0, y: 5.5 }], 8.2, 0.89, 0.97),
        te('gl-sq-te', 'TE OUT', [{ x: 33.5, y: 0 }, { x: 33.5, y: 4.5 }, { x: RIGHT_SIDE - 1.5, y: 4.5 }], 7.6, 0.82, 0.98),
        wr('gl-sq-r', 'SLANT', [{ x: 45.0, y: 0 }, { x: 45.0, y: 3.0 }, { x: 30.0, y: 8.5 }], 8.3, 0.88, 0.97),
      ],
    },
    {
      id: 'gl-whip-fade-r',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL WHIP & FADE',
      receivers: [
        wr('gl-wfr-l', 'SLANT', [{ x: 8.0, y: 0 }, { x: 8.0, y: 3.0 }, { x: 23.0, y: 8.5 }], 8.3, 0.88, 0.97),
        te('gl-wfr-te', 'TE DRAG', [{ x: 19.5, y: 0 }, { x: 19.5, y: 3.0 }, { x: 38.0, y: 4.5 }], 7.5, 0.82, 0.98),
        wr('gl-wfr-whip', 'WHIP R', [{ x: 36.0, y: 0 }, { x: 36.0, y: 3.5 }, { x: 32.0, y: 4.5 }, { x: RIGHT_SIDE - 1.5, y: 5.5 }], 8.3, 0.91, 0.97),
        wr('gl-wfr-r', 'BACK FADE', [{ x: 45.5, y: 0 }, { x: 45.5, y: 4.5 }, { x: RIGHT_SIDE - 1.0, y: 11.0 }], 8.5, 0.83, 0.96),
      ],
    },
    {
      id: 'gl-all-hitches-te',
      formation: 'GOAL_LINE',
      shortYardage: true,
      goalLine: true,
      name: 'GL ALL HITCHES',
      receivers: [
        wr('gl-aht-l', 'HITCH', [{ x: 8.5, y: 0 }, { x: 8.5, y: 5.5 }, { x: 10.0, y: 4.5 }], 8.2, 0.89, 0.97),
        te('gl-aht-te1', 'TE SIT', [{ x: 19.5, y: 0 }, { x: 19.5, y: 5.5 }, { x: 22.5, y: 5.5 }], 7.5, 0.82, 0.98),
        te('gl-aht-te2', 'TE OUT R', [{ x: 33.5, y: 0 }, { x: 33.5, y: 4.5 }, { x: RIGHT_SIDE - 1.5, y: 5.0 }], 7.6, 0.82, 0.98),
        wr('gl-aht-r', 'PYLON FADE', [{ x: 45.0, y: 0 }, { x: 45.0, y: 4.0 }, { x: RIGHT_SIDE - 1.0, y: 10.5 }], 8.5, 0.83, 0.96),
      ],
    },
  ];

  // Extend deep vertical/post/fade routes (ending at >= 40 yds) so they run cleanly through PLAYABLE_DEPTH
  const deepTargetY = FIELD.PLAYABLE_DEPTH + 5;
  for (const play of PLAYBOOK) {
    for (const rec of play.receivers) {
      const r = rec.route;
      if (!r || r.length < 2) continue;
      const last = r[r.length - 1];
      const prev = r[r.length - 2];
      if (last.y >= 40 && last.y < deepTargetY) {
        const dy = last.y - prev.y;
        if (dy > 0.5) {
          const dx = last.x - prev.x;
          const extraY = deepTargetY - last.y;
          const nextX = Math.max(LEFT_SIDE, Math.min(RIGHT_SIDE, last.x + (dx / dy) * extraY));
          r[r.length - 1] = { x: Math.round(nextX * 100) / 100, y: deepTargetY };
        }
      }
    }
  }

  global.QBConfig.FORMATIONS = FORMATIONS;
  global.QBConfig.PLAYBOOK = PLAYBOOK;
})(window);
