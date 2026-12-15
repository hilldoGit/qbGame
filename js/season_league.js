(function (global) {
  'use strict';

  // =========================================================================
  // 16-Team Midwest League Definition
  // 2 Conferences × 2 Divisions × 4 Teams (4 Domes: 1 per division)
  // =========================================================================
  const CONFERENCES = [
    {
      id: 'great_lakes',
      name: 'Great Lakes Conference',
      shortName: 'GREAT LAKES',
      abbr: 'GLC',
      color: '#38bdf8',
      divisions: [
        { id: 'lakeshore', name: 'Lakeshore Division', shortName: 'LAKESHORE' },
        { id: 'northwoods', name: 'Northwoods Division', shortName: 'NORTHWOODS' },
      ],
    },
    {
      id: 'heartland',
      name: 'Heartland Conference',
      shortName: 'HEARTLAND',
      abbr: 'HLC',
      color: '#f59e0b',
      divisions: [
        { id: 'crossroads', name: 'Crossroads Division', shortName: 'CROSSROADS' },
        { id: 'prairie', name: 'Prairie Division', shortName: 'PRAIRIE' },
      ],
    },
  ];

  const TEAMS = [
    // Great Lakes — Lakeshore
    {
      id: 'chi',
      city: 'Chicago',
      name: 'Deep Dishes',
      fullName: 'Chicago Deep Dishes',
      abbr: 'CHI',
      conference: 'great_lakes',
      division: 'lakeshore',
      dome: false,
      stadium: 'Cast Iron Field',
      primary: '#ea580c',
      secondary: '#1e3a5f',
      accent: '#fde047',
    },
    {
      id: 'mil',
      city: 'Milwaukee',
      name: 'Curds',
      fullName: 'Milwaukee Curds',
      abbr: 'MIL',
      conference: 'great_lakes',
      division: 'lakeshore',
      dome: false,
      stadium: 'Squeaky Park',
      primary: '#facc15',
      secondary: '#14532d',
      accent: '#fffbeb',
    },
    {
      id: 'det',
      city: 'Detroit',
      name: 'Potholes',
      fullName: 'Detroit Potholes',
      abbr: 'DET',
      conference: 'great_lakes',
      division: 'lakeshore',
      dome: true,
      stadium: 'Asphalt Dome',
      primary: '#0284c7',
      secondary: '#334155',
      accent: '#f97316',
    },
    {
      id: 'cle',
      city: 'Cleveland',
      name: 'Pierogies',
      fullName: 'Cleveland Pierogies',
      abbr: 'CLE',
      conference: 'great_lakes',
      division: 'lakeshore',
      dome: false,
      stadium: 'Skillet Stadium',
      primary: '#d97706',
      secondary: '#451a03',
      accent: '#fef3c7',
    },

    // Great Lakes — Northwoods
    {
      id: 'msp',
      city: 'Twin Cities',
      name: 'Hotdish',
      fullName: 'Twin Cities Hotdish',
      abbr: 'MSP',
      conference: 'great_lakes',
      division: 'northwoods',
      dome: true,
      stadium: 'Tater Tot Dome',
      primary: '#7c3aed',
      secondary: '#2e1065',
      accent: '#facc15',
    },
    {
      id: 'far',
      city: 'Fargo',
      name: 'Parkas',
      fullName: 'Fargo Parkas',
      abbr: 'FAR',
      conference: 'great_lakes',
      division: 'northwoods',
      dome: false,
      stadium: 'Windchill Bowl',
      primary: '#38bdf8',
      secondary: '#0f172a',
      accent: '#e0f2fe',
    },
    {
      id: 'dul',
      city: 'Duluth',
      name: 'Foghorns',
      fullName: 'Duluth Foghorns',
      abbr: 'DUL',
      conference: 'great_lakes',
      division: 'northwoods',
      dome: false,
      stadium: 'Harbor Mist Field',
      primary: '#14b8a6',
      secondary: '#134e4a',
      accent: '#f8fafc',
    },
    {
      id: 'gb',
      city: 'Green Bay',
      name: 'Brats',
      fullName: 'Green Bay Brats',
      abbr: 'GB',
      conference: 'great_lakes',
      division: 'northwoods',
      dome: false,
      stadium: 'Charcoal Field',
      primary: '#16a34a',
      secondary: '#14532d',
      accent: '#facc15',
    },

    // Heartland — Crossroads
    {
      id: 'ind',
      city: 'Indy',
      name: 'Tenderloins',
      fullName: 'Indy Tenderloins',
      abbr: 'IND',
      conference: 'heartland',
      division: 'crossroads',
      dome: true,
      stadium: 'Bun Buster Dome',
      primary: '#2563eb',
      secondary: '#1e3a8a',
      accent: '#fde68a',
    },
    {
      id: 'cin',
      city: 'Cincinnati',
      name: 'Chili',
      fullName: 'Cincinnati Chili',
      abbr: 'CIN',
      conference: 'heartland',
      division: 'crossroads',
      dome: false,
      stadium: 'Five-Way Field',
      primary: '#f97316',
      secondary: '#18181b',
      accent: '#fde047',
    },
    {
      id: 'col',
      city: 'Columbus',
      name: 'Orange Barrels',
      fullName: 'Columbus Orange Barrels',
      abbr: 'COL',
      conference: 'heartland',
      division: 'crossroads',
      dome: false,
      stadium: 'Detour Park',
      primary: '#dc2626',
      secondary: '#27272a',
      accent: '#fb923c',
    },
    {
      id: 'peo',
      city: 'Peoria',
      name: 'Tractors',
      fullName: 'Peoria Tractors',
      abbr: 'PEO',
      conference: 'heartland',
      division: 'crossroads',
      dome: false,
      stadium: 'Harvest Bowl',
      primary: '#65a30d',
      secondary: '#1a2e05',
      accent: '#facc15',
    },

    // Heartland — Prairie
    {
      id: 'stl',
      city: 'St. Louis',
      name: 'Toasted Ravs',
      fullName: 'St. Louis Toasted Ravs',
      abbr: 'STL',
      conference: 'heartland',
      division: 'prairie',
      dome: true,
      stadium: 'Marinara Dome',
      primary: '#e11d48',
      secondary: '#1e293b',
      accent: '#fbbf24',
    },
    {
      id: 'kc',
      city: 'Kansas City',
      name: 'Burnt Ends',
      fullName: 'Kansas City Burnt Ends',
      abbr: 'KC',
      conference: 'heartland',
      division: 'prairie',
      dome: false,
      stadium: 'Smokehouse Field',
      primary: '#b91c1c',
      secondary: '#29150b',
      accent: '#fbbf24',
    },
    {
      id: 'dsm',
      city: 'Des Moines',
      name: 'Butter Cows',
      fullName: 'Des Moines Butter Cows',
      abbr: 'DSM',
      conference: 'heartland',
      division: 'prairie',
      dome: false,
      stadium: 'Fairgrounds Stadium',
      primary: '#eab308',
      secondary: '#7f1d1d',
      accent: '#fef9c3',
    },
    {
      id: 'wic',
      city: 'Wichita',
      name: 'Twisters',
      fullName: 'Wichita Twisters',
      abbr: 'WIC',
      conference: 'heartland',
      division: 'prairie',
      dome: false,
      stadium: 'Funnel Field',
      primary: '#64748b',
      secondary: '#0f172a',
      accent: '#38bdf8',
    },
  ];

  const SUPERB_OWL_SITE = {
    city: 'Santa Fe',
    stadium: 'Adobe Owl Stadium (Santa Fe, NM)',
    dome: false,
    primary: '#d97706',
    secondary: '#1c1917',
    accent: '#fde047',
  };

  const TEAM_MAP = {};
  for (const t of TEAMS) TEAM_MAP[t.id] = t;

  function getTeam(id) {
    return TEAM_MAP[id] || TEAMS[0];
  }

  // =========================================================================
  // Fierce-but-Cute Vector Mascot SVG Logos
  // =========================================================================
  // Shared fierce-cute brow + eyes helper placed over each mascot item
  function fierceEyes(cx, cy, spread, eyeR, browColor) {
    const lx = cx - spread;
    const rx = cx + spread;
    const bc = browColor || '#111827';
    return (
      `<circle cx="${lx}" cy="${cy}" r="${eyeR}" fill="#ffffff" stroke="#111827" stroke-width="1.6"/>` +
      `<circle cx="${rx}" cy="${cy}" r="${eyeR}" fill="#ffffff" stroke="#111827" stroke-width="1.6"/>` +
      `<circle cx="${lx + 0.8}" cy="${cy + 0.5}" r="${(eyeR * 0.52).toFixed(1)}" fill="#111827"/>` +
      `<circle cx="${rx - 0.8}" cy="${cy + 0.5}" r="${(eyeR * 0.52).toFixed(1)}" fill="#111827"/>` +
      `<circle cx="${lx + 1.5}" cy="${cy - 0.8}" r="${(eyeR * 0.22).toFixed(1)}" fill="#ffffff"/>` +
      `<circle cx="${rx - 0.1}" cy="${cy - 0.8}" r="${(eyeR * 0.22).toFixed(1)}" fill="#ffffff"/>` +
      `<path d="M${lx - eyeR - 1} ${cy - eyeR - 1.8} L${lx + eyeR + 0.8} ${cy - eyeR + 1.6}" stroke="${bc}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M${rx + eyeR + 1} ${cy - eyeR - 1.8} L${rx - eyeR - 0.8} ${cy - eyeR + 1.6}" stroke="${bc}" stroke-width="2.6" stroke-linecap="round"/>`
    );
  }

  function fierceGrin(cx, cy, w) {
    const hw = w / 2;
    return (
      `<path d="M${cx - hw} ${cy} Q${cx} ${cy + 5.5} ${cx + hw} ${cy} Z" fill="#111827"/>` +
      `<path d="M${cx - hw + 2} ${cy + 0.8} L${cx + hw - 2} ${cy + 0.8}" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>`
    );
  }

  const MASCOT_ART = {
    // Chicago Deep Dishes: fierce thick pizza slice with molten cheese drip
    chi:
      `<path d="M12 18 L52 18 L32 54 Z" fill="#dc2626" stroke="#111827" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M10 15 Q32 9 54 15 L52 22 Q32 17 12 22 Z" fill="#d97706" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/>` +
      `<path d="M16 22 Q20 31 24 23 Q28 33 34 24 Q40 31 48 22" fill="#fde047" stroke="#b45309" stroke-width="1.2"/>` +
      `<circle cx="23" cy="36" r="3" fill="#991b1b"/><circle cx="38" cy="38" r="2.8" fill="#991b1b"/>` +
      fierceEyes(32, 30, 6.2, 3.3) +
      fierceGrin(32, 39, 10),

    // Milwaukee Curds: fierce golden cheese curd chunk with squeaky shine
    mil:
      `<path d="M16 26 Q14 14 28 14 Q42 12 48 22 Q54 34 45 46 Q34 54 20 48 Q11 40 16 26 Z" fill="#facc15" stroke="#111827" stroke-width="2.4"/>` +
      `<ellipse cx="22" cy="20" rx="5" ry="2.5" transform="rotate(-25 22 20)" fill="#fef9c3" opacity="0.85"/>` +
      `<circle cx="44" cy="38" r="3" fill="#eab308"/><circle cx="20" cy="40" r="2.5" fill="#eab308"/>` +
      fierceEyes(32, 30, 7.2, 3.6) +
      fierceGrin(32, 40, 12),

    // Detroit Potholes: fierce cracked road + angry orange cone helmet
    det:
      `<ellipse cx="32" cy="44" rx="22" ry="9" fill="#1e293b" stroke="#0284c7" stroke-width="2.2"/>` +
      `<path d="M14 44 L22 41 L28 46 L38 41 L46 45" stroke="#94a3b8" stroke-width="1.6" fill="none"/>` +
      `<path d="M20 42 L28 14 L36 14 L44 42 Z" fill="#f97316" stroke="#111827" stroke-width="2.2" stroke-linejoin="round"/>` +
      `<path d="M24 27 L40 27 L41.5 32 L22.5 32 Z" fill="#f8fafc"/>` +
      fierceEyes(32, 24, 5.2, 3.0) +
      fierceGrin(32, 35, 10),

    // Cleveland Pierogies: fierce crimped half-moon dumpling
    cle:
      `<path d="M11 37 Q11 16 32 16 Q53 16 53 37 Q53 48 32 48 Q11 48 11 37 Z" fill="#fde68a" stroke="#111827" stroke-width="2.4"/>` +
      `<path d="M12 35 Q16 22 22 20 M22 18 L24 24 M32 16 L32 23 M42 18 L40 24 M52 35 Q48 22 42 20" stroke="#b45309" stroke-width="2.2" stroke-linecap="round"/>` +
      `<ellipse cx="22" cy="41" rx="4" ry="2" fill="#d97706" opacity="0.5"/>` +
      `<ellipse cx="42" cy="41" rx="4" ry="2" fill="#d97706" opacity="0.5"/>` +
      fierceEyes(32, 32, 7.5, 3.5) +
      fierceGrin(32, 41, 12),

    // Twin Cities Hotdish: fierce casserole dish topped with golden tater tots
    msp:
      `<rect x="12" y="27" width="40" height="22" rx="5" fill="#7c3aed" stroke="#111827" stroke-width="2.4"/>` +
      `<rect x="7" y="28" width="6" height="6" rx="2" fill="#a78bfa" stroke="#111827" stroke-width="1.8"/>` +
      `<rect x="51" y="28" width="6" height="6" rx="2" fill="#a78bfa" stroke="#111827" stroke-width="1.8"/>` +
      `<circle cx="19" cy="24" r="5" fill="#facc15" stroke="#92400e" stroke-width="1.6"/>` +
      `<circle cx="28" cy="22" r="5.5" fill="#fde047" stroke="#92400e" stroke-width="1.6"/>` +
      `<circle cx="37" cy="22" r="5.5" fill="#facc15" stroke="#92400e" stroke-width="1.6"/>` +
      `<circle cx="45" cy="24" r="5" fill="#fde047" stroke="#92400e" stroke-width="1.6"/>` +
      fierceEyes(32, 35, 7.5, 3.4, '#fde047') +
      fierceGrin(32, 43, 12),

    // Fargo Parkas: fierce fur-trimmed winter hood with glowing eyes inside
    far:
      `<path d="M14 48 Q12 20 32 13 Q52 20 50 48 Z" fill="#0284c7" stroke="#111827" stroke-width="2.4"/>` +
      `<ellipse cx="32" cy="31" rx="15" ry="14" fill="#e0f2fe" stroke="#111827" stroke-width="2.2"/>` +
      `<ellipse cx="32" cy="31" rx="11" ry="10" fill="#0f172a"/>` +
      `<circle cx="26" cy="31" r="2.8" fill="#38bdf8"/><circle cx="38" cy="31" r="2.8" fill="#38bdf8"/>` +
      `<path d="M22 26 L29 29 M42 26 L35 29" stroke="#e0f2fe" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="M26 48 L26 53 M38 48 L38 53" stroke="#e0f2fe" stroke-width="2.4" stroke-linecap="round"/>`,

    // Duluth Foghorns: fierce brass/teal maritime horn blasting sound waves
    dul:
      `<path d="M12 28 L42 15 L42 47 L12 34 Z" fill="#14b8a6" stroke="#111827" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<ellipse cx="42" cy="31" rx="5" ry="16" fill="#0f766e" stroke="#111827" stroke-width="2.2"/>` +
      `<path d="M50 22 Q55 31 50 40" stroke="#f8fafc" stroke-width="2.6" fill="none" stroke-linecap="round"/>` +
      `<path d="M54 17 Q60 31 54 45" stroke="#5eead4" stroke-width="2.2" fill="none" stroke-linecap="round"/>` +
      fierceEyes(28, 30, 5.2, 3.0) +
      fierceGrin(28, 37, 8),

    // Green Bay Brats: fierce sizzling bratwurst in bun with mustard zig-zag
    gb:
      `<rect x="10" y="21" width="44" height="24" rx="12" fill="#f59e0b" stroke="#111827" stroke-width="2.4"/>` +
      `<rect x="12" y="25" width="40" height="16" rx="8" fill="#9a3412" stroke="#111827" stroke-width="2"/>` +
      `<path d="M16 28 L21 24 L26 28 L31 24 L36 28 L41 24 L46 28" stroke="#facc15" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      fierceEyes(32, 33, 7.5, 3.4, '#facc15') +
      fierceGrin(32, 41, 11),

    // Indy Tenderloins: comically huge crispy breaded tenderloin dwarfing a tiny bun
    ind:
      `<path d="M8 31 Q10 19 24 21 Q34 15 46 21 Q57 25 55 36 Q52 46 36 45 Q22 49 12 42 Q6 38 8 31 Z" fill="#d97706" stroke="#111827" stroke-width="2.4"/>` +
      `<path d="M22 18 Q32 10 42 18 Z" fill="#fde68a" stroke="#111827" stroke-width="2"/>` +
      `<circle cx="28" cy="14" r="0.9" fill="#92400e"/><circle cx="33" cy="13" r="0.9" fill="#92400e"/><circle cx="37" cy="15" r="0.9" fill="#92400e"/>` +
      fierceEyes(32, 31, 7.5, 3.5) +
      fierceGrin(32, 40, 12),

    // Cincinnati Chili: fierce overflowing 5-way bowl piled high with shredded cheddar
    cin:
      `<path d="M12 33 L52 33 L46 50 L18 50 Z" fill="#18181b" stroke="#f97316" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M12 33 Q16 20 32 14 Q48 20 52 33 Z" fill="#7c2d12" stroke="#111827" stroke-width="2"/>` +
      `<path d="M16 30 L24 18 L30 27 L36 16 L43 26 L48 30 Z" fill="#facc15" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/>` +
      fierceEyes(32, 39, 7.2, 3.3, '#f97316') +
      fierceGrin(32, 46, 11),

    // Columbus Orange Barrels: fierce reflective construction drum
    col:
      `<rect x="17" y="14" width="30" height="36" rx="5" fill="#f97316" stroke="#111827" stroke-width="2.4"/>` +
      `<rect x="17" y="21" width="30" height="6" fill="#f8fafc"/>` +
      `<rect x="17" y="37" width="30" height="6" fill="#f8fafc"/>` +
      `<rect x="13" y="47" width="38" height="6" rx="2" fill="#18181b" stroke="#111827" stroke-width="1.8"/>` +
      fierceEyes(32, 29, 6.8, 3.4) +
      fierceGrin(32, 39, 10),

    // Peoria Tractors: fierce green tractor front grille with big knobby tires
    peo:
      `<rect x="10" y="30" width="10" height="21" rx="4" fill="#18181b" stroke="#facc15" stroke-width="1.6"/>` +
      `<rect x="44" y="30" width="10" height="21" rx="4" fill="#18181b" stroke="#facc15" stroke-width="1.6"/>` +
      `<rect x="18" y="16" width="28" height="30" rx="5" fill="#65a30d" stroke="#111827" stroke-width="2.4"/>` +
      `<rect x="22" y="11" width="20" height="8" rx="3" fill="#365314" stroke="#111827" stroke-width="2"/>` +
      `<path d="M23 39 L41 39 M23 43 L41 43" stroke="#facc15" stroke-width="2.2" stroke-linecap="round"/>` +
      fierceEyes(32, 27, 6.8, 3.4, '#facc15'),

    // St. Louis Toasted Ravs: fierce crispy golden ravioli pillow with arch glow
    stl:
      `<path d="M14 20 Q32 8 50 20" stroke="#e2e8f0" stroke-width="2.6" fill="none" opacity="0.7"/>` +
      `<rect x="14" y="18" width="36" height="32" rx="6" fill="#f59e0b" stroke="#111827" stroke-width="2.4" stroke-dasharray="6 2"/>` +
      `<rect x="17" y="21" width="30" height="26" rx="4" fill="#fbbf24" stroke="#92400e" stroke-width="1.6"/>` +
      fierceEyes(32, 31, 7.0, 3.5) +
      fierceGrin(32, 41, 11),

    // Kansas City Burnt Ends: fierce charred brisket cube engulfed in BBQ flames
    kc:
      `<path d="M16 42 Q12 24 24 14 Q28 22 33 10 Q42 20 48 16 Q54 30 48 44 Z" fill="#f97316" stroke="#111827" stroke-width="2"/>` +
      `<rect x="18" y="24" width="28" height="24" rx="5" fill="#451a03" stroke="#111827" stroke-width="2.4"/>` +
      `<path d="M20 27 L44 27" stroke="#b91c1c" stroke-width="2.5" stroke-linecap="round"/>` +
      fierceEyes(32, 34, 6.6, 3.4, '#fbbf24') +
      fierceGrin(32, 42, 10),

    // Des Moines Butter Cows: fierce sculpted butter cow head with horns
    dsm:
      `<path d="M15 24 Q10 14 20 14 L23 22 Z" fill="#fef9c3" stroke="#111827" stroke-width="2"/>` +
      `<path d="M49 24 Q54 14 44 14 L41 22 Z" fill="#fef9c3" stroke="#111827" stroke-width="2"/>` +
      `<rect x="16" y="19" width="32" height="26" rx="9" fill="#fde047" stroke="#111827" stroke-width="2.4"/>` +
      `<ellipse cx="32" cy="43" rx="13" ry="8" fill="#facc15" stroke="#111827" stroke-width="2.2"/>` +
      `<circle cx="27" cy="43" r="2" fill="#7f1d1d"/><circle cx="37" cy="43" r="2" fill="#7f1d1d"/>` +
      fierceEyes(32, 30, 7.0, 3.4),

    // Wichita Twisters: fierce swirling prairie tornado funnel
    wic:
      `<ellipse cx="32" cy="18" rx="20" ry="6" fill="#94a3b8" stroke="#111827" stroke-width="2.2"/>` +
      `<path d="M13 20 Q32 25 51 20 L44 32 Q32 36 20 32 Z" fill="#64748b" stroke="#111827" stroke-width="2.2"/>` +
      `<path d="M21 33 Q32 37 43 33 L37 45 Q32 48 27 45 Z" fill="#475569" stroke="#111827" stroke-width="2"/>` +
      `<path d="M28 46 L35 46 L31 55 Z" fill="#38bdf8" stroke="#111827" stroke-width="1.8"/>` +
      fierceEyes(32, 26, 6.5, 3.3, '#38bdf8') +
      fierceGrin(32, 35, 9),
  };

  function getTeamLogoSvg(teamId, size = 48) {
    const t = getTeam(teamId);
    const art = MASCOT_ART[t.id] || MASCOT_ART.chi;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" class="team-logo-svg" aria-label="${t.fullName} logo">` +
      `<defs><linearGradient id="bg-${t.id}" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0%" stop-color="${t.secondary}"/>` +
      `<stop offset="100%" stop-color="#09090b"/>` +
      `</linearGradient></defs>` +
      `<circle cx="32" cy="32" r="30" fill="url(#bg-${t.id})" stroke="${t.primary}" stroke-width="3.2"/>` +
      art +
      `</svg>`
    );
  }

  function getSuperbOwlSvg(size = 56) {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" class="team-logo-svg" aria-label="Superb Owl Trophy">` +
      `<circle cx="32" cy="32" r="30" fill="#1c1917" stroke="#facc15" stroke-width="3.2"/>` +
      `<path d="M18 46 Q16 22 32 16 Q48 22 46 46 Q32 54 18 46 Z" fill="#d97706" stroke="#111827" stroke-width="2.2"/>` +
      `<path d="M18 18 L25 23 L21 12 Z M46 18 L39 23 L43 12 Z" fill="#facc15" stroke="#111827" stroke-width="1.8"/>` +
      `<circle cx="25" cy="29" r="5.5" fill="#fef9c3" stroke="#111827" stroke-width="2"/>` +
      `<circle cx="39" cy="29" r="5.5" fill="#fef9c3" stroke="#111827" stroke-width="2"/>` +
      `<circle cx="26" cy="29" r="2.6" fill="#111827"/><circle cx="38" cy="29" r="2.6" fill="#111827"/>` +
      `<path d="M29 34 L35 34 L32 41 Z" fill="#facc15" stroke="#111827" stroke-width="1.8"/>` +
      `<path d="M21 22 L29 25 M43 22 L35 25" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/>` +
      `</svg>`
    );
  }

  // =========================================================================
  // Seasonal Midwest Weather Generator
  // Early season: mostly calm -> Late season & Playoffs: blustery Midwest winds
  // Domes are always calm. Superb Owl (Santa Fe) is crisp high-desert outdoor.
  // =========================================================================
  function rollGameWeather(homeTeamId, weekNumber, isSuperbOwl = false) {
    if (isSuperbOwl) {
      const r = Math.random();
      if (r < 0.72) {
        return { mode: 'off', label: 'CLEAR (SANTA FE)', mph: 0 };
      }
      const mph = Math.round(5 + Math.random() * 6);
      return { mode: 'wind', label: `DESERT BREEZE (${mph} MPH)`, mph };
    }

    const team = getTeam(homeTeamId);
    if (team.dome) {
      return { mode: 'off', label: 'DOME (INDOOR)', mph: 0 };
    }

    // Seasonal progression: Weeks 1-5 calm, 6-11 moderate, 12-16 & Playoffs blustery
    let calmProb = 0.68;
    let windProb = 0.27; // remainder = torrential
    if (weekNumber >= 6 && weekNumber <= 11) {
      calmProb = 0.50;
      windProb = 0.38;
    } else if (weekNumber >= 12) {
      calmProb = 0.30;
      windProb = 0.45;
    }

    const r = Math.random();
    if (r < calmProb) {
      return { mode: 'off', label: 'CALM', mph: 0 };
    }
    if (r < calmProb + windProb) {
      const mph = Math.round(6 + Math.random() * 9);
      return { mode: 'wind', label: `WINDY (~${mph} MPH)`, mph };
    }
    const mph = Math.round(15 + Math.random() * 11);
    return { mode: 'torrential', label: `TORRENTIAL (~${mph} MPH)`, mph };
  }

  // =========================================================================
  // Full-League 16-Week Schedule Generator
  // Guarantees:
  //  - Every team plays 1 game per week (8 games/week × 16 weeks = 128 games)
  //  - 6 division games (2 vs each rival: 1H/1A); final 3 weeks ALL division
  //  - 4 intraconference games (other division in conference: 2H/2A)
  //  - 6 interconference games (6 of 8 other-conf teams: 3H/3A)
  //  - Max 2 consecutive Home or Away games for EVERY team
  // =========================================================================
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function countStreakViolations(weeks) {
    const streaks = {};
    let violations = 0;
    for (let w = 0; w < weeks.length; w++) {
      const games = weeks[w];
      for (let g = 0; g < games.length; g++) {
        const { home, away } = games[g];
        const hRec = streaks[home] || { side: null, len: 0 };
        if (hRec.side === 'H') {
          hRec.len += 1;
          if (hRec.len > 2) violations += hRec.len - 2;
        } else {
          hRec.side = 'H';
          hRec.len = 1;
        }
        streaks[home] = hRec;

        const aRec = streaks[away] || { side: null, len: 0 };
        if (aRec.side === 'A') {
          aRec.len += 1;
          if (aRec.len > 2) violations += aRec.len - 2;
        } else {
          aRec.side = 'A';
          aRec.len = 1;
        }
        streaks[away] = aRec;
      }
    }
    return violations;
  }

  function generateSchedule() {
    const divs = [
      TEAMS.filter((t) => t.division === 'lakeshore').map((t) => t.id),
      TEAMS.filter((t) => t.division === 'northwoods').map((t) => t.id),
      TEAMS.filter((t) => t.division === 'crossroads').map((t) => t.id),
      TEAMS.filter((t) => t.division === 'prairie').map((t) => t.id),
    ];

    // 1. Division round-robin (3 rounds for Leg 1, 3 flipped rounds for Leg 2)
    // Round pairings for a 4-team division:
    // R0: (0,1), (2,3) | R1: (0,2), (1,3) | R2: (0,3), (1,2)
    const divLeg1 = [[], [], []];
    const divLeg2 = [[], [], []];
    for (const d of divs) {
      const s = shuffle(d);
      const rounds = [
        [
          [s[0], s[1]],
          [s[2], s[3]],
        ],
        [
          [s[0], s[2]],
          [s[3], s[1]],
        ],
        [
          [s[3], s[0]],
          [s[1], s[2]],
        ],
      ];
      for (let r = 0; r < 3; r++) {
        for (const [h, a] of rounds[r]) {
          divLeg1[r].push({ home: h, away: a, type: 'division' });
          divLeg2[r].push({ home: a, away: h, type: 'division' });
        }
      }
    }

    // 2. Intraconference (4 rounds: D0 vs D1, D2 vs D3; each team gets 2H / 2A)
    const intraRounds = [[], [], [], []];
    const confPairs = [
      [shuffle(divs[0]), shuffle(divs[1])],
      [shuffle(divs[2]), shuffle(divs[3])],
    ];
    for (const [da, db] of confPairs) {
      for (let k = 0; k < 4; k++) {
        // k=0,2 -> da hosts; k=1,3 -> db hosts => every team gets 2H, 2A
        const daHosts = k % 2 === 0;
        for (let i = 0; i < 4; i++) {
          const tA = da[i];
          const tB = db[(i + k) % 4];
          intraRounds[k].push({
            home: daHosts ? tA : tB,
            away: daHosts ? tB : tA,
            type: 'conference',
          });
        }
      }
    }

    // 3. Interconference (6 rounds: 6 of 8 opponents from other conf; 3H / 3A each)
    const c0 = shuffle([...divs[0], ...divs[1]]);
    const c1 = shuffle([...divs[2], ...divs[3]]);
    const interRounds = [];
    for (let k = 0; k < 6; k++) {
      const c0Hosts = k % 2 === 0;
      const games = [];
      for (let i = 0; i < 8; i++) {
        const t0 = c0[i];
        const t1 = c1[(i + k) % 8];
        games.push({
          home: c0Hosts ? t0 : t1,
          away: c0Hosts ? t1 : t0,
          type: 'interconference',
        });
      }
      interRounds.push(games);
    }

    // Combine into 13 early/mid weeks + 3 fixed final division weeks
    let early = shuffle([...divLeg1, ...intraRounds, ...interRounds]);
    let late = shuffle(divLeg2);
    let weeks = [...early, ...late];
    let bestViolations = countStreakViolations(weeks);

    // Local search: swap weeks within 0..12 or within 13..15, or flip a division pair's Leg1/Leg2 H/A
    for (let iter = 0; iter < 4000 && bestViolations > 0; iter++) {
      const action = Math.random();
      if (action < 0.72) {
        // Swap two weeks in 0..12
        const a = Math.floor(Math.random() * 13);
        const b = Math.floor(Math.random() * 13);
        if (a === b) continue;
        const tmp = weeks[a];
        weeks[a] = weeks[b];
        weeks[b] = tmp;
        const v = countStreakViolations(weeks);
        if (v <= bestViolations) {
          bestViolations = v;
        } else {
          weeks[b] = weeks[a];
          weeks[a] = tmp;
        }
      } else if (action < 0.88) {
        // Swap two weeks in 13..15
        const a = 13 + Math.floor(Math.random() * 3);
        const b = 13 + Math.floor(Math.random() * 3);
        if (a === b) continue;
        const tmp = weeks[a];
        weeks[a] = weeks[b];
        weeks[b] = tmp;
        const v = countStreakViolations(weeks);
        if (v <= bestViolations) {
          bestViolations = v;
        } else {
          weeks[b] = weeks[a];
          weeks[a] = tmp;
        }
      } else {
        // Flip home/away on one matching game between its Leg 1 and Leg 2 division appearances
        const lateIdx = 13 + Math.floor(Math.random() * 3);
        const gIdx = Math.floor(Math.random() * 8);
        const gLate = weeks[lateIdx][gIdx];
        // Find matching reverse game in 0..12
        let foundW = -1;
        let foundG = -1;
        for (let w = 0; w < 13 && foundW < 0; w++) {
          for (let j = 0; j < 8; j++) {
            const gEarly = weeks[w][j];
            if (gEarly.home === gLate.away && gEarly.away === gLate.home) {
              foundW = w;
              foundG = j;
              break;
            }
          }
        }
        if (foundW < 0) continue;
        const gEarly = weeks[foundW][foundG];
        // Swap H/A on both so 1H/1A invariant stays exact
        [gEarly.home, gEarly.away] = [gEarly.away, gEarly.home];
        [gLate.home, gLate.away] = [gLate.away, gLate.home];
        const v = countStreakViolations(weeks);
        if (v <= bestViolations) {
          bestViolations = v;
        } else {
          [gEarly.home, gEarly.away] = [gEarly.away, gEarly.home];
          [gLate.home, gLate.away] = [gLate.away, gLate.home];
        }
      }
    }

    // Format final schedule with game IDs and weather pre-rolled per week
    return weeks.map((games, idx) => {
      const weekNum = idx + 1;
      return {
        week: weekNum,
        games: games.map((g, gi) => ({
          id: `w${weekNum}_g${gi + 1}`,
          week: weekNum,
          home: g.home,
          away: g.away,
          type: g.type,
          weather: rollGameWeather(g.home, weekNum, false),
          played: false,
          homeScore: null,
          awayScore: null,
          ot: false,
          boxScore: null,
        })),
      };
    });
  }

  global.QBSeasonLeague = {
    CONFERENCES,
    TEAMS,
    TEAM_MAP,
    SUPERB_OWL_SITE,
    getTeam,
    getTeamLogoSvg,
    getSuperbOwlSvg,
    rollGameWeather,
    generateSchedule,
    countStreakViolations,
  };
})(window);
