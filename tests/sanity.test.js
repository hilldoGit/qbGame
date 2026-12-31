'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT_DIR, loadScripts } = require('./helpers');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

function parseIndexLocalScripts(html) {
  const matches = [];
  const re = /<script\s+[^>]*src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const src = m[1];
    if (/^https?:\/\//i.test(src)) continue;
    const [filePath, query = ''] = src.split('?');
    const vMatch = /(?:^|&)v=([^&]+)/.exec(query);
    matches.push({ src, filePath, version: vMatch ? vMatch[1] : null });
  }
  return matches;
}

function parseSwPrecache(swText) {
  const appVersionMatch = /const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/.exec(swText);
  const blockMatch = /const\s+PRECACHE_URLS\s*=\s*\[([\s\S]*?)\];/.exec(swText);
  const urls = [];
  if (blockMatch) {
    const re = /['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(blockMatch[1])) !== null) {
      urls.push(m[1]);
    }
  }
  return {
    appVersion: appVersionMatch ? appVersionMatch[1] : null,
    urls,
  };
}

describe('Sanity & PWA / asset drift checks', () => {
  const html = readText('index.html');
  const swText = readText('sw.js');
  const indexScripts = parseIndexLocalScripts(html);
  const swInfo = parseSwPrecache(swText);
  const cfgCtx = loadScripts(['js/config.js']);
  const gameVersion = cfgCtx.QBConfig.GAME.VERSION;

  it('every local <script> in index.html exists on disk', () => {
    assert.ok(indexScripts.length > 0, 'Expected local scripts in index.html');
    for (const s of indexScripts) {
      const fullPath = path.join(ROOT_DIR, s.filePath);
      assert.ok(fs.existsSync(fullPath), `Missing script referenced by index.html: ${s.filePath}`);
    }
  });

  it('every local asset in sw.js PRECACHE_URLS exists on disk', () => {
    assert.ok(swInfo.urls.length > 0, 'Expected PRECACHE_URLS in sw.js');
    for (const rawUrl of swInfo.urls) {
      const [cleanPath] = rawUrl.split('?');
      if (cleanPath === './' || cleanPath === '/') continue;
      const rel = cleanPath.replace(/^\.\//, '');
      const fullPath = path.join(ROOT_DIR, rel);
      assert.ok(fs.existsSync(fullPath), `Missing precached asset in sw.js: ${rel}`);
    }
  });

  it('every local JS script in index.html is precached by sw.js', () => {
    const precachedFiles = new Set(
      swInfo.urls.map((u) => u.split('?')[0].replace(/^\.\//, ''))
    );
    for (const s of indexScripts) {
      assert.ok(
        precachedFiles.has(s.filePath),
        `index.html loads ${s.filePath} but sw.js PRECACHE_URLS does not include it`
      );
    }
  });

  it('config.js GAME.VERSION, sw.js APP_VERSION, and cache-busting ?v= tags stay in sync', () => {
    assert.equal(
      swInfo.appVersion,
      gameVersion,
      `sw.js APP_VERSION (${swInfo.appVersion}) !== config.js GAME.VERSION (${gameVersion})`
    );

    const mismatchedIndex = indexScripts.filter((s) => s.version && s.version !== gameVersion);
    assert.equal(
      mismatchedIndex.length,
      0,
      `index.html has ?v= tags out of sync with ${gameVersion}: ${mismatchedIndex
        .map((s) => `${s.filePath}?v=${s.version}`)
        .join(', ')}`
    );

    const mismatchedSw = swInfo.urls.filter((u) => {
      const m = /[?&]v=([^&]+)/.exec(u);
      return m && m[1] !== gameVersion;
    });
    assert.equal(
      mismatchedSw.length,
      0,
      `sw.js PRECACHE_URLS has ?v= tags out of sync with ${gameVersion}: ${mismatchedSw
        .slice(0, 5)
        .join(', ')}${mismatchedSw.length > 5 ? ` (+${mismatchedSw.length - 5} more)` : ''}`
    );
  });

  it('core logic modules load cleanly in index.html order with expected globals', () => {
    const ctx = loadScripts([
      'js/config.js',
      'js/playbook.js',
      'js/entities.js',
      'js/fullgame.js',
      'js/season_league.js',
      'js/season_engine.js',
    ]);
    assert.ok(ctx.QBConfig, 'QBConfig missing');
    assert.ok(ctx.QBEntities, 'QBEntities missing');
    assert.ok(ctx.QBFullGame, 'QBFullGame missing');
    assert.ok(ctx.QBSeasonLeague, 'QBSeasonLeague missing');
    assert.ok(ctx.QBSeasonEngine, 'QBSeasonEngine missing');
  });
});
