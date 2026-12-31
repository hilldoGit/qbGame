'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT_DIR = path.resolve(__dirname, '..');

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(String(key)) ? store.get(String(key)) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
  };
}

/**
 * Load one or more browser-style IIFE scripts (relative to repo root)
 * into an isolated Node VM sandbox with a minimal browser-like global.
 */
function loadScripts(scriptPaths, overrides = {}) {
  const storage = createMemoryStorage();
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Infinity,
    NaN,
    isNaN,
    isFinite,
    parseInt,
    parseFloat,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    localStorage: storage,
    sessionStorage: createMemoryStorage(),
    ...overrides,
  };

  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const context = vm.createContext(sandbox);

  for (const relPath of scriptPaths) {
    const absPath = path.join(ROOT_DIR, relPath);
    const code = fs.readFileSync(absPath, 'utf8');
    vm.runInContext(code, context, { filename: absPath });
  }

  return sandbox;
}

/**
 * Deterministic Mulberry32 PRNG wrapper for Math.random inside a VM context
 * (or host global) so simulation tests are repeatable and never flaky.
 */
function withSeededRandom(seed, targetMath, fn) {
  let a = seed >>> 0;
  const origRandom = targetMath.random;
  targetMath.random = function seededRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return fn();
  } finally {
    targetMath.random = origRandom;
  }
}

module.exports = {
  ROOT_DIR,
  createMemoryStorage,
  loadScripts,
  withSeededRandom,
};
