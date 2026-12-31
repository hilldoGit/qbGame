'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('./helpers');

describe('QBEntities core physics & geometry', () => {
  const ctx = loadScripts(['js/config.js', 'js/playbook.js', 'js/entities.js']);
  const { FIELD, PLAYBOOK, DEFAULT_QB } = ctx.QBConfig;
  const { Quarterback, Receiver, Football, LaserRobot, clamp } = ctx.QBEntities;

  it('clamp bounds values accurately', () => {
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(-3, 0, 10), 0);
    assert.equal(clamp(42, 0, 10), 10);
  });

  it('Quarterback initializes with expected coordinates and throw speed', () => {
    const qb = new Quarterback(DEFAULT_QB);
    assert.equal(qb.x, DEFAULT_QB.x);
    assert.equal(qb.y, DEFAULT_QB.y);
    assert.ok(qb.throwSpeed > 0);
  });

  it('Receiver clamps sidelines and advances along route on update()', () => {
    const play = PLAYBOOK[0];
    const spec = play.receivers[0];
    const wr = new Receiver(spec);

    assert.equal(wr.x, wr.route[0].x);
    assert.equal(wr.y, wr.route[0].y);
    assert.ok(wr.totalRouteLength > 0);

    const startY = wr.y;
    for (let i = 0; i < 60; i++) {
      wr.update(1 / 60);
    }
    assert.ok(wr.distanceTraveled > 0, 'Receiver should travel along route');
    assert.ok(wr.y > startY, 'Receiver should move downfield');
    assert.ok(wr.x >= FIELD.SIDELINE_INBOUND_PAD && wr.x <= FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD);
  });

  it('Football classifies throw types and flies toward target', () => {
    const bullet = new Football(26.6, -5, 26.6, 20, 28, 0.0);
    const touch = new Football(26.6, -5, 26.6, 20, 28, 0.5);
    const lob = new Football(26.6, -5, 26.6, 20, 28, 0.9);

    assert.equal(bullet.throwType, 'BULLET');
    assert.equal(touch.throwType, 'TOUCH');
    assert.equal(lob.throwType, 'LOB');

    // Step bullet until it grounds
    let steps = 0;
    while (!bullet.grounded && steps < 300) {
      bullet.update(1 / 60);
      steps += 1;
    }
    assert.equal(bullet.grounded, true, 'Football should eventually ground');
    assert.ok(bullet.distanceTraveled > 10, 'Football should travel downfield');
    assert.ok(steps < 300, 'Football flight should terminate');
  });

  it('LaserRobot containsPoint checks FOV angle and range accurately', () => {
    const bot = new LaserRobot(25, 20);
    bot.angle = 0; // pointing straight +x

    assert.equal(bot.containsPoint(25 + bot.range * 0.5, 20), true);
    assert.equal(bot.containsPoint(25 + bot.range + 5, 20), false); // out of range
    assert.equal(bot.containsPoint(25 - 5, 20), false); // behind robot
  });
});
