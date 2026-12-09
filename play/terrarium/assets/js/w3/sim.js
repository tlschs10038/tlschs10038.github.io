/* 작은 생태계 3D — 생태 시뮬레이션
 * 생물의 3D 행동·지형 변형(땅굴·둔덕)·식물 성장·씨앗 확산을 맡습니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var L = root.W3Life, T = root.W3Terrain;
  var CELL = T.CELL, W = T.W, D = T.D, H = T.H;
  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function dist2(ax, az, bx, bz) { return (ax - bx) * (ax - bx) + (az - bz) * (az - bz); }

  var SPEC = {};
  function spec(id) { return SPEC[id]; }
  function initData() {
    if (root.TData) root.TData.SPECIES.forEach(function (s) { SPEC[s.id] = s; });
  }

  var LAND = { x0: 1.2, x1: W - 1.2, z0: 1.2, z1: D - 1.2 };
  var plantSeq = 0;

  /* ── 생물 ───────────────────────────────────────────── */
  function spawn(world, id, opts) {
    initData();
    var sp = spec(id);
    if (!sp) return null;
    var zone = sp.art.zone;
    var g = L.buildCreatureModel(sp);
    var c = {
      sp: sp, group: g, hidden: !!(opts && opts.hidden),
      wx: W * 0.5, wy: H * 0.5, wz: D * 0.55,
      tx: W * 0.5, tz: D * 0.55, ty: H * 0.5,
      dir: 1, anim: 'idle', animT: 0, t: rand(0, 10), phase: rand(0, TAU),
      state: 'idle', stateT: rand(1, 3), speed: 0.5 * (sp.art.s || 1),
      hunger: rand(0.3, 0.7), thirst: rand(0.3, 0.7), energy: rand(0.5, 1),
      age: 0, life: rand(60, 120), mood: null, meet: 0, meetWith: null,
      eatDrop: null, eatT: 0, alpha: 1, pet: 0, heart: 0, startle: 0,
      affinity: 0, hidden2: false, lastPet: 0, nextBlink: rand(2, 6), blink: 0,
      burrowT: 0, digT: rand(0.2, 0.8), surfaceT: rand(6, 16), moundT: 0,
      carr: null, seedT: rand(4, 10), glow: 0, x: 0.5, y: 0.5,
      sleeping: false, carried: null, kind: sp.kind, variant: (opts && opts.variant) || null
    };
    if (zone === 'under') {
      c.wx = rand(LAND.x0, LAND.x1); c.wz = rand(LAND.z0, LAND.z1);
      c.wy = world.terrain.heightAt(c.wx, c.wz) - rand(0.6, 1.4);
      c.anim = 'burrow';
    } else if (zone === 'water' || zone === 'deepwater') {
      var wp = world.findWaterNear(W * 0.5, D * 0.5, 3);
      if (!wp) { world.scene3.remove(g); return null; }   // 물이 없으면 물고기는 오지 않습니다
      c.wx = wp.x + rand(-0.6, 0.6); c.wz = wp.z + rand(-0.5, 0.5);
      c.wy = world.terrain.heightAt(c.wx, c.wz) + 0.3;
      c.anim = 'swim';
    } else if (zone === 'sky' || zone === 'air') {
      c.wx = rand(LAND.x0 + 1, LAND.x1 - 1); c.wz = rand(LAND.z0 + 1, LAND.z1 - 1);
      c.wy = H * (zone === 'sky' ? 0.72 : 0.6) + rand(-0.6, 0.6);
      c.anim = 'fly';
    } else if (zone === 'canopy' || zone === 'branch') {
      c.wx = rand(LAND.x0, LAND.x1); c.wz = rand(LAND.z0 + 1, LAND.z1 - 1);
      c.wy = world.terrain.heightAt(c.wx, c.wz) + 2.2;
      c.anim = 'perch';
    } else {
      c.wx = rand(LAND.x0, LAND.x1); c.wz = rand(LAND.z0, LAND.z1);
      c.wy = world.terrain.heightAt(c.wx, c.wz);
      c.anim = 'walk';
    }
    c.tx = c.wx; c.tz = c.wz; c.ty = c.wy;
    if (zone === 'under') c.group.rotation.z = Math.PI / 2;   // 흙 속에서는 옆으로
    g.position.set(c.wx, c.wy + (zone === 'under' ? 0 : 0), c.wz);
    g.rotation.y = rand(0, TAU);
    if (sp.art.form === 'fish' || zone === 'water' || zone === 'deepwater') g.rotation.z = 0;
    world.scene3.add(g);
    if (opts && opts.hidden) {
      g.traverse(function (o) { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.18; } });
      c.anim = 'idle';
    }
    world.creatures.push(c);
    return c;
  }

  function remove(world, c) {
    if (!c) return;
    world.scene3.remove(c.group);
    c.group.traverse(function (o) { if (o.geometry && o.geometry !== L.G.sphere) o.geometry.dispose && o.geometry.dispose(); });
    var i = world.creatures.indexOf(c);
    if (i >= 0) world.creatures.splice(i, 1);
  }

  /* ── 지형 위 표면 높이 ──────────────────────────────── */
  function groundY(world, x, z) { return world.terrain.heightAt(x, z); }

  function pickTarget(world, c) {
    var zone = c.sp.art.zone;
    if (zone === 'water' || zone === 'deepwater') {
      var wp = world.findWaterNear(c.wx, c.wz);
      c.tx = wp ? wp.x : c.wx; c.tz = wp ? wp.z : c.wz;
      c.ty = wp ? wp.y : c.wy;
      return;
    }
    if (zone === 'air' || zone === 'sky') {
      c.tx = clamp(c.wx + rand(-4, 4), LAND.x0, LAND.x1);
      c.tz = clamp(c.wz + rand(-3, 3), LAND.z0, LAND.z1);
      c.ty = clamp(c.wy + rand(-1.2, 1.2), H * (zone === 'sky' ? 0.62 : 0.45), H * 0.92);
      return;
    }
    if (zone === 'under') {
      /* 단면 보기 중에는 절개면 바로 안쪽을 오가게 — 잘린 단면에서 움직이는 모습이 보이도록 */
      var vp = world.viewPlane;
      if (vp && vp.on) {
        var back = vp.plane - vp.sign * rand(0.42, 1.05);
        if (vp.axis === 'z') {
          c.tx = clamp(c.wx + rand(-3, 3), LAND.x0, LAND.x1);
          c.tz = clamp(back, LAND.z0, LAND.z1);
        } else {
          c.tx = clamp(back, LAND.x0, LAND.x1);
          c.tz = clamp(c.wz + rand(-2, 2), LAND.z0, LAND.z1);
        }
        c.ty = clamp(c.wy + rand(-0.9, 0.9), 1.0, groundY(world, c.tx, c.tz) - 0.5);
        return;
      }
      c.tx = clamp(c.wx + rand(-3, 3), LAND.x0, LAND.x1);
      c.tz = clamp(c.wz + rand(-2, 2), LAND.z0, LAND.z1);
      c.ty = clamp(c.wy + rand(-0.9, 0.9), 1.0, groundY(world, c.tx, c.tz) - 0.5);
      return;
    }
    if (zone === 'canopy' || zone === 'branch') {
      c.tx = clamp(c.wx + rand(-2.5, 2.5), LAND.x0, LAND.x1);
      c.tz = clamp(c.wz + rand(-2, 2), LAND.z0, LAND.z1);
      c.ty = groundY(world, c.tx, c.tz) + rand(1.6, 2.6);
      return;
    }
    /* 지상 생물은 물을 피해 걷습니다 */
    var tries = 0, nx, nz;
    do {
      nx = clamp(c.wx + rand(-3.5, 3.5), LAND.x0, LAND.x1);
      nz = clamp(c.wz + rand(-2.6, 2.6), LAND.z0, LAND.z1);
      tries++;
    } while (tries < 8 && world.terrain.waterAt(nx, nz) > 0.25 && c.sp.kind !== 'amphibian');
    c.tx = nx; c.tz = nz;
    c.ty = groundY(world, nx, nz);
  }

  function turnTo(c, tx, tz, dt, rate) {
    var dx = tx - c.wx, dz = tz - c.wz;
    if (Math.abs(dx) + Math.abs(dz) < 0.02) return;
    var want = Math.atan2(dx, dz);
    var cur = c.group.rotation.y;
    var diff = ((want - cur + Math.PI * 3) % TAU) - Math.PI;
    c.group.rotation.y = cur + diff * Math.min(1, dt * (rate || 6));
    c.dir = Math.cos(cur + diff * 0.5) >= 0 ? 1 : -1;
  }

  function moveToward(c, dt, speed) {
    var dx = c.tx - c.wx, dz = c.tz - c.wz, dy = c.ty - c.wy;
    var d = Math.hypot(dx, dz);
    if (d < 0.06) return true;
    var step = speed * dt;
    c.wx += dx / d * Math.min(d, step);
    c.wz += dz / d * Math.min(d, step);
    if (Math.abs(dy) > 0.001) c.wy += clamp(dy, -step, step) * 0.9;
    return false;
  }

  /* ── 생물 갱신 ──────────────────────────────────────── */
  function updateCreatures(world, dt) {
    var terrain = world.terrain;
    for (var i = world.creatures.length - 1; i >= 0; i--) {
      var c = world.creatures[i];
      c.t += dt;
      c.age += dt;
      c.animT += dt;
      if (c.pet > 0) c.pet = Math.max(0, c.pet - dt);
      if (c.heart > 0) c.heart = Math.max(0, c.heart - dt);
      if (c.startle > 0) c.startle = Math.max(0, c.startle - dt);
      var zone = c.sp.art.zone;

      /* 먹이 · 배고픔 */
      c.hunger = clamp(c.hunger + dt * 0.012, 0, 1);
      c.thirst = clamp(c.thirst + dt * 0.014, 0, 1);
      c.energy = clamp(c.energy - dt * 0.006, 0, 1);

      if (zone === 'under') {
        updateBurrower(world, c, dt);
      } else if (zone === 'water' || zone === 'deepwater') {
        updateSwimmer(world, c, dt);
      } else if (zone === 'air' || zone === 'sky') {
        updateFlyer(world, c, dt);
      } else if (zone === 'canopy' || zone === 'branch') {
        updatePerched(world, c, dt);
      } else {
        updateWalker(world, c, dt);
      }

      /* 다가간 먹이 먹기 */
      if (c.eatDrop && c.eatDrop.alive) {
        var d2 = Math.hypot(c.wx - c.eatDrop.x, c.wz - c.eatDrop.z);
        if (d2 < 0.55) {
          c.anim = 'eat'; c.eatT += dt;
          if (c.eatT > 0.55) {
            c.eatT = 0;
            if (world.hooks.onBite) world.hooks.onBite(c.eatDrop.id, c);
            if (world.hooks.onMoment && Math.random() < 0.2) world.hooks.onMoment(c, 'eat');
            world.spark(c.wx, c.wy + 0.4, c.wz, 4, 0xd8c08a);
          }
        }
      }
      if (c.hunger < 0.45) c.eatDrop = (c.eatDrop && c.eatDrop.alive) ? c.eatDrop : world.nearestFood(c);
      else if (c.eatDrop && c.hunger < 0.2) c.eatDrop = null;

      /* 위치 반영 */
      c.group.position.set(c.wx, c.wy, c.wz);
      c.x = c.wx / W;
      c.y = 1 - c.wy / H;
      animate(world, c, dt);
    }
  }

  function updateWalker(world, c, dt) {
    var terrain = world.terrain;
    var onWater = terrain.waterAt(c.wx, c.wz) > 0.12;
    if (onWater && c.sp.kind !== 'amphibian' && c.sp.art.form !== 'bird') {
      c.wy = Math.max(c.wy, terrain.heightAt(c.wx, c.wz) + 0.2);
    }
    var moved = false;
    if (c.state === 'idle') {
      c.stateT -= dt;
      if (c.stateT <= 0) { c.state = 'walk'; c.stateT = rand(2.5, 6); pickTarget(world, c); }
      c.anim = c.sp.art.form === 'frog' ? 'idle' : 'idle';
    } else if (c.state === 'walk') {
      c.stateT -= dt;
      turnTo(c, c.tx, c.tz, dt);
      moved = moveToward(c, dt, 0.62 * (c.sp.art.s || 1) * (c.anim === 'hop' ? 1.5 : 1));
      c.anim = 'walk';
      if (moved || c.stateT <= 0) {
        if (c.hunger > 0.7 && Math.random() < 0.35) { c.state = 'eat'; c.stateT = 2.2; }
        else if (c.thirst > 0.7 && world.findWaterNear(c.wx, c.wz) && Math.random() < 0.6) { c.state = 'drink'; c.stateT = 2.4; }
        else if (c.energy < 0.25 && Math.random() < 0.5) { c.state = 'sleep'; c.stateT = rand(6, 12); }
        else { c.state = 'idle'; c.stateT = rand(1.2, 3.4); }
      }
    } else if (c.state === 'eat') {
      c.stateT -= dt;
      c.anim = 'eat';
      if (c.stateT <= 0) { c.state = 'idle'; c.stateT = rand(0.8, 2); }
    } else if (c.state === 'drink') {
      var wp = world.findWaterNear(c.wx, c.wz);
      if (!wp) { c.state = 'idle'; c.stateT = 1; }
      else {
        c.tx = wp.x; c.tz = wp.z;
        turnTo(c, c.tx, c.tz, dt);
        moveToward(c, dt, 0.5);
        c.anim = 'drink';
        c.stateT -= dt;
        if (c.stateT <= 0) { c.thirst = 0; c.state = 'idle'; c.stateT = 1.4; world.ripple(wp.x, wp.y, wp.z); }
      }
    } else if (c.state === 'sleep') {
      c.stateT -= dt;
      c.anim = 'nap';
      if (c.stateT <= 0) { c.energy = 1; c.state = 'idle'; c.stateT = 1; }
    }
    /* 표면에 붙습니다 */
    var gy = groundY(world, c.wx, c.wz);
    c.wy += (gy - c.wy) * Math.min(1, dt * 12);
    c.ty = groundY(world, c.tx, c.tz);
    /* 개구리는 물에 들어가기도 */
    if (c.sp.kind === 'amphibian' && terrain.waterAt(c.wx, c.wz) > 0.2) {
      c.wy = Math.max(c.wy, terrain.heightAt(c.wx, c.wz) + 0.1);
    }
    /* 씨앗 옮기기 — 다람쥐·새·벌·나비 */
    var foodTags = (c.sp.need && c.sp.need.food) || [];
    if (typeof foodTags === 'string') foodTags = [foodTags];
    if (/bushyTail|nectar|seed|sweet|bushy/.test((c.sp.art.fl || []).join(' ') + ' ' + foodTags.join(' ')) && c.sp.art.zone === 'ground') {
      c.seedT -= dt;
      if (c.seedT <= 0) {
        c.seedT = rand(9, 20);
        if (world.plantSeedNear(c.wx + rand(-1.2, 1.2), c.wz + rand(-1.2, 1.2), c.sp.id)) {
          world.spark(c.wx, c.wy + 0.3, c.wz, 3, 0x9fce6a);
        }
      }
    }
  }

  function updateFlyer(world, c, dt) {
    if (c.state === 'landed') {
      c.stateT -= dt;
      c.anim = 'perch';
      c.wy += (groundY(world, c.wx, c.wz) + 0.1 - c.wy) * Math.min(1, dt * 3);
      if (c.stateT <= 0) { c.state = 'fly'; c.stateT = rand(3, 7); pickTarget(world, c); }
      return;
    }
    c.anim = 'fly';
    turnTo(c, c.tx, c.tz, dt, 3);
    var done = moveToward(c, dt, 1.5 * (c.sp.art.s || 1));
    c.wy += Math.sin(c.t * 2.4 + c.phase) * dt * 0.35;
    c.stateT -= dt;
    if (done || c.stateT <= 0) {
      if (Math.random() < 0.35) {
        c.state = 'landed'; c.stateT = rand(3, 8);
        c.wx = c.tx; c.wz = c.tz;
      } else {
        pickTarget(world, c); c.stateT = rand(3, 8);
      }
    }
  }

  function updateSwimmer(world, c, dt) {
    var terrain = world.terrain;
    var depth = terrain.waterAt(c.wx, c.wz);
    if (depth < 0.08) {
      var wp = world.findWaterNear(c.wx, c.wz);
      if (wp) { c.tx = wp.x; c.tz = wp.z; c.ty = wp.y; turnTo(c, c.tx, c.tz, dt, 3); moveToward(c, dt, 1.0); c.anim = 'walk'; }
      else { c.anim = 'idle'; c.wy = groundY(world, c.wx, c.wz) + 0.15; }
      return;
    }
    c.anim = 'swim';
    if (c.stateT > 0) c.stateT -= dt;
    if (c.stateT <= 0 || Math.hypot(c.tx - c.wx, c.tz - c.wz) < 0.1) { pickTarget(world, c); c.stateT = rand(2.5, 6); }
    turnTo(c, c.tx, c.tz, dt, 2.4);
    moveToward(c, dt, 0.55 * (c.sp.art.s || 1));
    var surf = terrain.heightAt(c.wx, c.wz) + depth;
    c.ty = clamp(c.ty, terrain.heightAt(c.wx, c.wz) + 0.18, surf - 0.1);
    c.wy += (c.ty - c.wy) * Math.min(1, dt * 2);
    if (Math.random() < dt * 0.8) world.bubbleAt(c.wx, c.wy + 0.2, c.wz);
    /* 물고기가 바닥을 쪼아 작은 구멍을 냅니다 */
    if (depth > 0.3 && Math.random() < dt * 0.10) {
      var gy = terrain.heightAt(c.wx, c.wz);
      terrain.dig(c.wx, gy - 0.25, c.wz, 0.32);
      world.puff(c.wx, gy - 0.1, c.wz, 4, 0x8f7a5a);
    }
  }

  function updatePerched(world, c, dt) {
    c.anim = c.state === 'fly' ? 'fly' : 'perch';
    if (c.stateT > 0) c.stateT -= dt;
    if (c.state === 'fly') {
      turnTo(c, c.tx, c.tz, dt, 3);
      var done = moveToward(c, dt, 1.2);
      if (done) { c.state = 'perch'; c.stateT = rand(3, 8); }
    } else {
      c.wy += (groundY(world, c.wx, c.wz) + 2.0 - c.wy) * Math.min(1, dt * 2);
      if (c.stateT <= 0) { c.state = 'fly'; c.stateT = rand(2, 5); pickTarget(world, c); }
    }
  }

  /* 땅속 생물 — 실제로 3D 흙을 파내며 지나갑니다 */
  function updateBurrower(world, c, dt) {
    var terrain = world.terrain;
    c.anim = 'burrow';
    c.stateT -= dt;
    if (c.stateT <= 0 || Math.hypot(c.tx - c.wx, c.tz - c.wz) < 0.15) { pickTarget(world, c); c.stateT = rand(3, 7); }
    turnTo(c, c.tx, c.tz, dt, 2);
    moveToward(c, dt, 0.42 * (c.sp.art.s || 1));
    c.ty = clamp(c.ty, 0.9, groundY(world, c.wx, c.wz) - 0.35);
    c.wy += (c.ty - c.wy) * Math.min(1, dt * 0.8);
    /* 몸이 지나가는 자리를 실제로 파냅니다 */
    c.digT -= dt;
    if (c.digT <= 0) {
      c.digT = 0.34;
      var r = c.sp.art.form === 'ant' ? 0.30 : (c.sp.art.form === 'mammal' ? 0.55 : 0.38);
      terrain.dig(c.wx, c.wy + 0.1, c.wz, r);
      world.puff(c.wx, c.wy, c.wz, c.sp.art.form === 'ant' ? 2 : 4, 0x7a5f42);
      if (world.hooks.onDig) world.hooks.onDig(c);
    }
    /* 가끔 지표로 올라와 흙무덤을 만듭니다 (두더지·개미) */
    c.surfaceT -= dt;
    if (c.surfaceT <= 0) {
      c.surfaceT = rand(18, 40);
      if (c.sp.art.form !== 'salamander') {
        var gy = groundY(world, c.wx, c.wz);
        terrain.fill(c.wx, gy + CELL * 0.2, c.wz, 0.65, T.M.soil);
        terrain.fill(c.wx, gy + CELL * 0.8, c.wz, 0.42, T.M.grass);
        world.puff(c.wx, gy + 0.2, c.wz, 10, 0x6d4f33);
        c.wy = gy + 0.4;
        c.moundT = 3;
        if (world.hooks.onMound) world.hooks.onMound(c);
      }
    }
  }

  /* ── 애니메이션 ────────────────────────────────────── */
  function animate(world, c, dt) {
    var g = c.group, parts = g.userData.parts || {};
    var form = c.sp.art.form;
    var t = c.t;
    var moving = c.anim === 'walk' || c.anim === 'burrow' || c.anim === 'swim' || c.anim === 'fly';
    var spK = (c.sp.art.s || 1);

    if (form === 'mammal') {
      var gait = moving ? Math.sin(t * (c.anim === 'walk' ? 9 : 5) * 1.0) : Math.sin(t * 2.2) * 0.12;
      if (parts.legs) {
        parts.legs.forEach(function (lp, i) {
          var s = (i % 2 === 0) ? 1 : -1;
          var f = (i < 2) ? 1 : -1;
          lp.rotation.x = gait * 0.55 * s + (moving ? 0 : 0.05);
        });
      }
      if (parts.tail) parts.tail.rotation.z = Math.sin(t * (moving ? 7 : 2.4) + c.phase) * (moving ? 0.28 : 0.16);
      if (parts.head) parts.head.rotation.y = Math.sin(t * 0.6 + c.phase) * 0.22 + (c.eatDrop ? Math.sin(t * 6) * 0.1 : 0);
      g.position.y = c.wy + (moving ? Math.abs(Math.sin(t * 9)) * 0.035 : Math.sin(t * 1.6 + c.phase) * 0.012);
      if (c.pet > 0) g.rotation.z = Math.sin(t * 22) * 0.05;
    } else if (form === 'bird') {
      if (parts.wings) {
        var flap = c.anim === 'fly' ? Math.sin(t * 18 + c.phase) * 0.9 : Math.sin(t * 2 + c.phase) * 0.08;
        parts.wings.forEach(function (wp) {
          wp.rotation.z = wp.userData.side * flap;
        });
      }
      if (parts.head) parts.head.rotation.x = c.anim === 'eat' || c.anim === 'drink' ? 0.6 : Math.sin(t * 1.4) * 0.08;
      if (parts.legs) parts.legs.forEach(function (lp, i) { lp.rotation.x = (c.anim === 'walk' ? Math.sin(t * 12 + i * Math.PI) * 0.5 : 0); });
      var hop = c.anim === 'walk' ? Math.abs(Math.sin(t * 6)) * 0.06 : 0;
      g.position.y = c.wy + hop;
    } else if (form === 'fish') {
      if (parts.tail) parts.tail.rotation.y = Math.sin(t * 7 + c.phase) * 0.5;
      g.position.y = c.wy + Math.sin(t * 1.8 + c.phase) * 0.02;
      g.rotation.z = Math.sin(t * 3.4 + c.phase) * 0.06;
    } else if (form === 'frog') {
      var hopK = (c.anim === 'walk') ? Math.abs(Math.sin(t * 5 + c.phase)) : 0;
      g.position.y = c.wy + hopK * 0.30;
      if (parts.legs) parts.legs.forEach(function (lp, i) { lp.rotation.x = (i > 1 ? 1 : 0) * hopK * 0.9; });
      if (parts.body) parts.body.scale.y = 1 + Math.sin(t * 4 + c.phase) * 0.03;
    } else if (form === 'salamander') {
      if (parts.tail) parts.tail.rotation.y = Math.sin(t * 5 + c.phase) * 0.5;
      g.position.y = c.wy + Math.sin(t * 2.2 + c.phase) * 0.01;
    } else if (form === 'snail') {
      g.position.y = c.wy + Math.sin(t * 1.2) * 0.005;
      if (parts.head) parts.head.position.z = 0.19 + Math.sin(t * 0.8) * 0.01;
    } else if (form === 'butterfly') {
      if (parts.wings) {
        var bf = Math.sin(t * 16 + c.phase) * 1.0;
        parts.wings.forEach(function (wp, i) { wp.rotation.z = (i ? -1 : 1) * bf * 0.7; });
      }
      g.position.y = c.wy + Math.sin(t * 3 + c.phase) * 0.08;
    } else if (form === 'dragonfly') {
      if (parts.wings) parts.wings.forEach(function (wp, i) { wp.rotation.z = (i % 2 ? -1 : 1) * Math.sin(t * 26 + i) * 0.35; });
      g.position.y = c.wy + Math.sin(t * 2.6 + c.phase) * 0.06;
    } else if (form === 'ant' || form === 'beetle' || form === 'ladybug' || form === 'cricket' || form === 'cicada' || form === 'longhorn' || form === 'waterbeetle' || form === 'firefly') {
      if (parts.legs) parts.legs.forEach(function (lp, i) { lp.rotation.x = moving ? Math.sin(t * 18 + i) * 0.4 : 0; });
      g.position.y = c.wy + (moving ? Math.abs(Math.sin(t * 18)) * 0.01 : 0);
      if (c.group.userData.glow) c.group.userData.glow.material.emissiveIntensity = 1.4 + Math.sin(t * 3) * 1.0;
    }
    if (c.sp.art.zone === 'under') {
      g.rotation.z = Math.PI / 2 + Math.PI / 2 * 0 + (c.sp.art.form === 'mammal' ? 0 : 0);
      g.position.y = c.wy;
    }
    if (c.sleeping) g.position.y -= 0.02;
  }

  /* ── 식물 ───────────────────────────────────────────── */
  function plantAt(world, x, z, sp, stage) {
    var g = L.buildPlantModel(sp, stage || 0);
    var y = world.terrain.heightAt(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rand(0, TAU);
    world.scene3.add(g);
    var pl = {
      id: 'p' + (++plantSeq), sp: sp, group: g, wx: x, wz: z, wy: y, stage: stage || 0,
      grow: 0, water: 0.5, t: rand(0, 10), h: g.userData.h || 0.3, seedCd: 0, pollinated: false
    };
    world.plants.push(pl);
    return pl;
  }

  function updatePlants(world, dt) {
    var terrain = world.terrain;
    var light = world.lightLevel();
    for (var i = world.plants.length - 1; i >= 0; i--) {
      var p = world.plants[i];
      p.t += dt;
      p.wy = terrain.heightAt(p.wx, p.wz);
      p.group.position.y += (p.wy - p.group.position.y) * Math.min(1, dt * 4);
      /* 물 · 빛에 따라 자랍니다 */
      var wet = terrain.waterAt(p.wx, p.wz) > 0.05 ? 1 : p.water;
      p.water = clamp(p.water - dt * 0.006 + (world.weather === 'rain' ? dt * 0.05 : 0), 0, 1);
      if (world.weather === 'rain') wet = 1;
      var rate = (0.055 + wet * 0.085) * (0.35 + light * 1.1);
      if (p.stage < 3) {
        p.grow += dt * rate;
        if (p.grow >= 1) {
          p.grow = 0; p.stage++;
          rebuildPlant(world, p);
          if (p.stage === 3 && world.hooks.onBloom) world.hooks.onBloom(p);
          world.spark(p.wx, p.wy + p.h, p.wz, 5, 0xfff0a8);
        }
      } else {
        p.grow = Math.min(1, p.grow + dt * rate * 0.4);
      }
      /* 바람에 흔들림 */
      var sway = Math.sin(p.t * 1.1 + p.sp.id.length) * 0.035;
      p.group.rotation.z = sway;
      /* 다 자란 꽃에 손님이 와서 씨앗을 퍼뜨립니다 */
      if (p.stage === 3) {
        p.seedCd -= dt;
        if (p.seedCd <= 0) {
          p.seedCd = rand(20, 45);
          if (Math.random() < 0.5) {
            var ang = rand(0, TAU), rr = rand(1.0, 2.4);
            plantSeedNear(world, p.wx + Math.cos(ang) * rr, p.wz + Math.sin(ang) * rr, 'seed:' + p.sp.id);
          }
        }
      }
    }
  }

  function rebuildPlant(world, p) {
    var nd = L.buildPlantModel(p.sp, p.stage);
    nd.position.copy(p.group.position);
    nd.rotation.copy(p.group.rotation);
    world.scene3.remove(p.group);
    p.group.traverse(function (o) { if (o.geometry && o.geometry.dispose && o.geometry !== L.G.sphereLite) o.geometry.dispose(); });
    p.group = nd;
    p.h = nd.userData.h || 0.3;
    world.scene3.add(nd);
  }

  function plantSeedNear(world, x, z, tag) {
    x = clamp(x, LAND.x0, LAND.x1); z = clamp(z, LAND.z0, LAND.z1);
    if (world.terrain.waterAt(x, z) > 0.4) return null;
    var existing = world.plants.some(function (p) { return dist2(p.wx, p.wz, x, z) < 0.36; });
    if (existing) return null;
    var sp = world.pickPlant(tag);
    if (!sp) return null;
    var p = plantAt(world, x, z, sp, 1);
    world.puff(x, world.terrain.heightAt(x, z) + 0.1, z, 4, 0x8f7a4a);
    return p;
  }

  root.W3Sim = {
    spawn: spawn, remove: remove, updateCreatures: updateCreatures,
    plantAt: plantAt, updatePlants: updatePlants, plantSeedNear: plantSeedNear,
    rebuildPlant: rebuildPlant, spec: spec, initData: initData, groundY: groundY
  };
}(typeof window !== 'undefined' ? window : this));
