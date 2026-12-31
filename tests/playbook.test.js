'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./helpers');

describe('Config & Playbook integrity', () => {
  const ctx = loadScripts(['js/config.js', 'js/playbook.js']);
  const { FIELD, GAME, FULL_GAME, FORMATIONS, PLAYBOOK } = ctx.QBConfig;

  it('defines valid core field and game constants', () => {
    assert.ok(FIELD.WIDTH > 50 && FIELD.WIDTH < 60);
    assert.ok(FIELD.PLAYABLE_DEPTH >= 40);
    assert.ok(FIELD.HASH_LEFT < FIELD.HASH_RIGHT);
    assert.ok(GAME.SACK_DURATION > 0);
    assert.ok(FULL_GAME.QUARTER_DURATION > 0);
    assert.ok(Array.isArray(FORMATIONS) && FORMATIONS.length >= 4);
    assert.ok(Array.isArray(PLAYBOOK) && PLAYBOOK.length >= 50);
  });

  it('every play has a unique ID, valid formation, and valid receivers', () => {
    const formationIds = new Set(FORMATIONS.map((f) => f.id));
    const seenPlayIds = new Set();

    for (const play of PLAYBOOK) {
      assert.ok(play.id && typeof play.id === 'string', 'Play missing string id');
      assert.ok(!seenPlayIds.has(play.id), `Duplicate play id: ${play.id}`);
      seenPlayIds.add(play.id);

      assert.ok(
        formationIds.has(play.formation),
        `Play "${play.id}" references unknown formation "${play.formation}"`
      );
      assert.ok(play.name && typeof play.name === 'string', `Play "${play.id}" missing name`);
      assert.ok(
        Array.isArray(play.receivers) && play.receivers.length >= 2,
        `Play "${play.id}" must have at least 2 receivers`
      );

      const seenWrIds = new Set();
      for (const wr of play.receivers) {
        assert.ok(wr.id && !seenWrIds.has(wr.id), `Duplicate/missing receiver id in "${play.id}"`);
        seenWrIds.add(wr.id);

        assert.ok(wr.speed > 0 && wr.speed <= 15, `Invalid speed ${wr.speed} on ${play.id}/${wr.id}`);
        assert.ok(wr.agility > 0 && wr.agility <= 1, `Invalid agility ${wr.agility} on ${play.id}/${wr.id}`);
        assert.ok(wr.catch > 0 && wr.catch <= 1, `Invalid catch ${wr.catch} on ${play.id}/${wr.id}`);

        assert.ok(
          Array.isArray(wr.route) && wr.route.length >= 2,
          `Receiver ${wr.id} in "${play.id}" needs at least 2 route waypoints`
        );
        for (const pt of wr.route) {
          assert.ok(
            Number.isFinite(pt.x) && pt.x >= 0 && pt.x <= FIELD.WIDTH,
            `Out-of-bounds route x=${pt.x} in "${play.id}"/${wr.id}`
          );
          assert.ok(
            Number.isFinite(pt.y) && pt.y >= -5 && pt.y <= FIELD.VIEW_MAX_Y + 5,
            `Out-of-bounds route y=${pt.y} in "${play.id}"/${wr.id}`
          );
        }
      }
    }
  });

  it('every formation has at least one play in the playbook', () => {
    for (const f of FORMATIONS) {
      const count = PLAYBOOK.filter((p) => p.formation === f.id).length;
      assert.ok(count > 0, `Formation "${f.id}" has 0 plays`);
    }
  });
});
