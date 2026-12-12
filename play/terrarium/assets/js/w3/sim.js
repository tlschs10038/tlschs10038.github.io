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
  var uidSeq = 0;

  /* 성장 단계 — 0 아기, 1 어린이, 2 성체(교배·산란 가능) */
  var STAGE_SCALE = [0.58, 0.8, 1];
  var STAGE_GROW = [70, 170];          // 다음 단계까지 (초 · 시뮬레이션 시간)
  function stageScale(st) { return STAGE_SCALE[clamp(st | 0, 0, 2)]; }

  /* ── 생물 ───────────────────────────────────────────── */
  function spawn(world, id, opts) {
    initData();
    opts = opts || {};
    var sp = spec(id);
    if (!sp) return null;
    var zone = sp.art.zone;
    var stage = opts.stage != null ? clamp(opts.stage | 0, 0, 2) : 2;
    var cols = (opts.colors && opts.colors.length) ? opts.colors.slice(0, 3) : null;
    var variant = opts.variant || null;
    var g = L.buildCreatureModel(sp, { colors: cols, variant: variant, scale: stageScale(stage), stage: stage });
    var c = {
      sp: sp, group: g, hidden: !!(opts && opts.hidden),
      uid: 'c' + (++uidSeq),
      stage: stage, growT: 0, gen: opts.gen || 1,
      lineage: opts.lineage || null, colors: cols, variant: variant,
      layCd: null, breedCd: 0, fedN: 0,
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
      if (sp.art.form === 'worm') {
        /* 지렁이 — 머리 방향과 지나온 길을 미리 잡아 둡니다 */
        c.wYaw = rand(0, TAU); c.wGoalYaw = c.wYaw;
        c.wig = rand(0, TAU); c.wDepth = rand(0.7, 1.3);
        c.trail = [];
        for (var ti = 0; ti < 26; ti++) {
          c.trail.push({ x: c.wx - Math.sin(c.wYaw) * ti * 0.05, y: c.wy, z: c.wz - Math.cos(c.wYaw) * ti * 0.05 });
        }
        c.trail.reverse();
        /* 처음 선 자리도 몸이 들어갈 만큼만 파 둡니다 */
        for (var dj2 = 0; dj2 < c.trail.length; dj2 += 9) {
          var tp2 = c.trail[dj2];
          world.terrain.dig(tp2.x, tp2.y, tp2.z, 0.30);
        }
        world.terrain.dig(c.wx, c.wy, c.wz, 0.32);
      }
    } else if (zone === 'water' || zone === 'deepwater') {
      var wp = world.findWaterNear(W * 0.5, D * 0.5, 3);
      if (!wp) { world.scene3.remove(g); return null; }   // 물이 없으면 물고기는 오지 않습니다
      c.wx = wp.x + rand(-0.6, 0.6); c.wz = wp.z + rand(-0.5, 0.5);
      c.wy = soilY(world, c.wx, c.wz) + 0.3;
      c.anim = 'swim';
      if (sp.id === 'water-strider') {                     // 소금쟁이는 수면 위에
        c.wy = world.terrain.heightAt(c.wx, c.wz) + 0.012;
        c.anim = 'walk';
      }
    } else if (zone === 'sky' || zone === 'air') {
      c.wx = rand(LAND.x0 + 1, LAND.x1 - 1); c.wz = rand(LAND.z0 + 1, LAND.z1 - 1);
      c.wy = flyY(world, c, c.wx, c.wz);
      c.anim = 'fly';
    } else if (zone === 'canopy' || zone === 'branch') {
      c.wx = rand(LAND.x0, LAND.x1); c.wz = rand(LAND.z0 + 1, LAND.z1 - 1);
      var ps0 = world.perchAt ? world.perchAt(c.wx, c.wz, 14, perchHigh(c)) : null;
      if (ps0) {
        c.wx = ps0.x; c.wz = ps0.z; c.wy = ps0.y;
        c.hasPerch = true; c.anim = 'perch';
      } else {
        /* 앉을 나무가 없으면 땅에 내려앉습니다 */
        c.wy = groundY(world, c.wx, c.wz);
        c.hasPerch = false; c.anim = 'walk';
      }
    } else {
      /* 지상 생물은 마른 땅에 옵니다 — 연못 한가운데 물 위에 서지 않게 */
      for (var gt = 0; gt < 12; gt++) {
        c.wx = rand(LAND.x0, LAND.x1); c.wz = rand(LAND.z0, LAND.z1);
        if (world.terrain.waterAt(c.wx, c.wz) < 0.05) break;
      }
      c.wy = groundY(world, c.wx, c.wz);
      c.anim = 'walk';
    }
    c.tx = c.wx; c.tz = c.wz; c.ty = c.wy;
    /* 알에서 깨어난 아기·교배 개체는 부모 옆에서 시작합니다 */
    if (opts.at) {
      c.wx = clamp(opts.at.x, LAND.x0, LAND.x1);
      c.wz = clamp(opts.at.z, LAND.z0, LAND.z1);
      c.wy = opts.at.y != null ? opts.at.y : world.terrain.heightAt(c.wx, c.wz);
      c.tx = c.wx; c.tz = c.wz; c.ty = c.wy;
    }
    g.position.set(c.wx, c.wy + (zone === 'under' ? 0 : 0), c.wz);
    g.rotation.y = rand(0, TAU);
    if (sp.art.form === 'fish' || zone === 'water' || zone === 'deepwater') g.rotation.z = 0;
    world.scene3.add(g);
    /* 나는 생물의 접지 그림자는 몸에 붙이지 않고 땅 위에 따로 그립니다.
       몸에 붙이면 하늘을 날 때 그림자까지 허공에 같이 떠 보입니다. */
    if (zone === 'sky' || zone === 'air' || zone === 'canopy' || zone === 'branch') {
      var sh0 = g.userData.shadow;
      if (sh0) {
        g.remove(sh0);
        sh0.position.set(c.wx, c.wy, c.wz);
        sh0.rotation.set(-Math.PI / 2, 0, 0);
        sh0.visible = false;
        world.scene3.add(sh0);
        c.groundShadow = sh0;
      }
    }
    if (opts && opts.hidden) {
      g.traverse(function (o) {
        if (!o.material) return;
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        var copy = mats.map(function (m) { return (m && m.clone) ? m.clone() : m; });
        copy.forEach(function (m) { if (m) { m.transparent = true; m.opacity = 0.18; } });
        o.material = Array.isArray(o.material) ? copy : copy[0];
      });
      c.anim = 'idle';
    }
    world.creatures.push(c);
    return c;
  }

  function remove(world, c) {
    if (!c) return;
    world.scene3.remove(c.group);
    c.group.traverse(function (o) { if (o.geometry && o.geometry !== L.G.sphere) o.geometry.dispose && o.geometry.dispose(); });
    if (c.groundShadow) {
      world.scene3.remove(c.groundShadow);
      if (c.groundShadow.geometry) c.groundShadow.geometry.dispose && c.groundShadow.geometry.dispose();
      c.groundShadow = null;
    }
    var i = world.creatures.indexOf(c);
    if (i >= 0) world.creatures.splice(i, 1);
  }

  /* ── 지형 위 표면 높이 ────────────────────────────────
     칸 높이 어림값(heightAt)이 아니라 눈에 보이는 등위면(surfaceY)을 씁니다.
     병 가장자리나 파낸 자리에서는 둘이 1m 넘게 벌어져, 어림값에 세우면
     생물이 실제 흙 위가 아니라 그 위 허공에 서게 됩니다. */
  function groundY(world, x, z) {
    var T = world.terrain;
    return T.surfaceY ? T.surfaceY(x, z) : T.heightAt(x, z);
  }
  /* 흙 표면(물 제외) — 물에 잠긴 자리에서 물바닥을 알아야 할 때 */
  function soilY(world, x, z) {
    var T = world.terrain;
    return T.soilAt ? T.soilAt(x, z) : groundY(world, x, z);
  }
  /* 가장 가까운 마른 땅 — 물에 빠진 땅 생물이 걸어 나갈 곳 */
  function nearestDry(world, x, z) {
    var T = world.terrain, best = null, bd = 1e9;
    for (var r = 0.7; r <= 4.2; r += 0.7) {
      for (var a = 0; a < 12; a++) {
        var ang = a / 12 * TAU + r;
        var px = clamp(x + Math.cos(ang) * r, LAND.x0, LAND.x1);
        var pz = clamp(z + Math.sin(ang) * r, LAND.z0, LAND.z1);
        if (T.waterAt(px, pz) > 0.02) continue;
        var d = dist2(px, pz, x, z);
        if (d < bd) { bd = d; best = { x: px, z: pz }; }
      }
      if (best) return best;
    }
    return best;
  }

  /* ── 나는 생물의 고도 띠 ───────────────────────────────
     예전에는 테라리움 절대 높이(H*0.72)에 띄웠습니다. 지형이 낮은 곳에서는
     발밑 땅에서 4m 넘게 떠서 '하늘에 뜬 벌레'가 됩니다. 늘 지금 발밑
     지면에서 잰 높이로 잽니다. */
  var FLY_BAND = { insect: [0.45, 1.45], bird: [1.10, 3.00], other: [0.75, 1.85] };
  function bandOf(c) {
    if (c.sp.art.form === 'bird' || c.sp.kind === 'bird') return FLY_BAND.bird;
    if (c.sp.kind === 'insect') return FLY_BAND.insect;
    return FLY_BAND.other;
  }
  function flyY(world, c, x, z, k) {
    var b = bandOf(c), g = groundY(world, x, z);
    if (k == null) k = Math.random();
    return Math.min(g + b[0] + (b[1] - b[0]) * k, H - 0.9);
  }
  /* 나무 위에 앉는 생물 — 새·포유류는 수관 위, 곤충은 줄기 중턱 */
  function perchHigh(c) { return c.sp.art.form === 'bird' || c.sp.kind === 'mammal'; }

  /* 꽃 위에 내려앉기 (벌·나비) — 먹이 필요 태그로 판단 */
  function landSpot(world, c) {
    if (!world.plants || c.sp.kind !== 'insect') return null;
    var foods = (c.sp.need && c.sp.need.food) || [];
    if (typeof foods === 'string') foods = [foods];
    if (!/nectar|sweet|honey/.test(foods.join(' '))) return null;
    var best = null, bd = 6.25;                       // 2.5²
    for (var i = 0; i < world.plants.length; i++) {
      var p = world.plants[i];
      if (p.stage < 2) continue;
      var d = dist2(p.wx, p.wz, c.wx, c.wz);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return null;
    var h = best.h || 0.3;
    return { x: best.wx, z: best.wz, y: best.wy + h * (best.stage >= 3 ? 0.92 : 0.62) + 0.02 };
  }

  function pickTarget(world, c) {
    var zone = c.sp.art.zone;
    if (zone === 'water' || zone === 'deepwater') {
      /* 제자리 근처 물속을 골라 이리저리 헤엄칩니다(모두 한 곳으로 몰리지 않게) */
      var T = world.terrain, best = null, bd = -1;
      for (var t = 0; t < 10; t++) {
        var nx = clamp(c.wx + rand(-3.4, 3.4), LAND.x0, LAND.x1);
        var nz = clamp(c.wz + rand(-2.8, 2.8), LAND.z0, LAND.z1);
        var dd = T.waterAt(nx, nz);
        if (dd > bd) { bd = dd; best = { x: nx, z: nz, y: T.heightAt(nx, nz) }; }
        if (dd > 0.16) break;
      }
      if (!best || bd < 0.04) best = world.findWaterNear(c.wx, c.wz) || best;
      c.tx = best ? best.x : c.wx; c.tz = best ? best.z : c.wz;
      /* 수면 바로 아래 ~ 바닥 위 사이를 오갑니다 */
      c.ty = best ? best.y - rand(0.22, 0.55) : c.wy;
      return;
    }
    if (zone === 'air' || zone === 'sky') {
      c.tx = clamp(c.wx + rand(-4, 4), LAND.x0, LAND.x1);
      c.tz = clamp(c.wz + rand(-3, 3), LAND.z0, LAND.z1);
      c.ty = flyY(world, c, c.tx, c.tz);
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
      var ps = world.perchAt ? world.perchAt(c.wx, c.wz, 14, perchHigh(c)) : null;
      if (ps) {
        c.tx = ps.x; c.tz = ps.z; c.ty = ps.y; c.hasPerch = true;
      } else {
        /* 나무가 없으면 지면으로 내려앉습니다 */
        c.tx = clamp(c.wx + rand(-2.5, 2.5), LAND.x0, LAND.x1);
        c.tz = clamp(c.wz + rand(-2, 2), LAND.z0, LAND.z1);
        c.ty = groundY(world, c.tx, c.tz);
        c.hasPerch = false;
      }
      return;
    }
    /* 지상 생물은 물을 피해 걷습니다 */
    var tries = 0, nx, nz;
    do {
      nx = clamp(c.wx + rand(-3.5, 3.5), LAND.x0, LAND.x1);
      nz = clamp(c.wz + rand(-2.6, 2.6), LAND.z0, LAND.z1);
      tries++;
    } while (tries < 12 && world.terrain.waterAt(nx, nz) > 0.06 && c.sp.kind !== 'amphibian');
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
      if (c.breedCd > 0) c.breedCd = Math.max(0, c.breedCd - dt);

      /* 성장 — 아기 → 어린이 → 성체 (먹이를 먹는 동안 더 빨리 자랍니다) */
      if (c.stage < 2 && (c.sp.art.zone || '') !== 'flora') {
        c.growT += dt * (c.eatDrop ? 1.6 : 1) * (c.stage === 0 ? 1 : 1.25);
        var need = STAGE_GROW[c.stage] || 999;
        if (c.growT >= need) {
          c.growT = 0;
          c.stage++;
          var bs = c.group.userData.baseScale || 1;
          c.group.scale.setScalar(bs * stageScale(c.stage));
          if (world.spark) world.spark(c.wx, c.wy + 0.3, c.wz, 10, 0xfff0b8);
          if (world.hooks && world.hooks.onStage) world.hooks.onStage(c);
        }
      }

      if (zone === 'under') {
        updateBurrower(world, c, dt);
      } else if (zone === 'water' || zone === 'deepwater') {
        if (c.sp.id === 'water-strider') updateSkater(world, c, dt);
        else updateSwimmer(world, c, dt);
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
    var wd = terrain.waterAt(c.wx, c.wz);
    var onWater = wd > 0.05;
    if (onWater && c.sp.kind !== 'amphibian' && c.sp.art.form !== 'bird') {
      /* 마른 땅 생물이 물에 들어가면 물 위에 서지 않고 물바닥을 딛고,
         汚은 가장 가까운 마른 땅으로 곧장 걸어 나옵니다. */
      if (!c.dryTarget || Math.random() < dt * 0.7) c.dryTarget = nearestDry(world, c.wx, c.wz);
      if (c.dryTarget) {
        c.state = 'walk'; c.stateT = rand(1.4, 2.8);
        c.tx = c.dryTarget.x; c.tz = c.dryTarget.z;
      }
      if (Math.random() < dt * 1.6) world.ripple(c.wx, terrain.heightAt(c.wx, c.wz), c.wz);
    } else if (!onWater) {
      c.dryTarget = null;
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
    /* 표면에 붙습니다 — 땅이 파여 발밑이 비면 중력을 받아 실제로 떨어집니다 */
    var gy = groundY(world, c.wx, c.wz);
    if (onWater && c.sp.art.form === 'bird') {
      gy = Math.max(gy, terrain.heightAt(c.wx, c.wz));      // 새만 물 위에 가볍게 앉습니다
    }
    if (gy < c.wy - 0.03) {
      c.fallV = (c.fallV || 0) - 9.7 * dt;
      c.wy += c.fallV * dt;
      if (c.wy <= gy) {
        c.wy = gy;
        if (c.fallV < -3.2 && world.puff) world.puff(c.wx, gy + 0.05, c.wz, 4, 0x8a6a48);
        c.fallV = 0;
        c.anim = c.state === 'idle' ? 'idle' : c.anim;
      }
    } else {
      c.wy += (gy - c.wy) * Math.min(1, dt * 12);
      c.fallV = 0;
    }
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
    var band = bandOf(c);
    if (c.state === 'landed') {
      c.stateT -= dt;
      c.anim = 'perch';
      var ly = c.landY != null ? c.landY : Math.max(groundY(world, c.wx, c.wz), world.terrain.heightAt(c.wx, c.wz)) + 0.06;
      c.wy += (ly - c.wy) * Math.min(1, dt * 3);
      if (c.stateT <= 0) { c.state = 'fly'; c.landY = null; c.stateT = rand(3, 7); pickTarget(world, c); }
      return;
    }
    c.anim = 'fly';
    turnTo(c, c.tx, c.tz, dt, 3);
    var done = moveToward(c, dt, 1.5 * (c.sp.art.s || 1));
    c.wy += Math.sin(c.t * 2.4 + c.phase) * dt * 0.35;
    /* 언덕을 넘어도 띠를 벗어나지 않게 — 지금 발밑 지면 기준으로 잡습니다 */
    var g = groundY(world, c.wx, c.wz);
    var lo = g + band[0] * 0.85, hi = Math.min(g + band[1], H - 0.9);
    if (c.wy < lo) c.wy = Math.min(lo, c.wy + dt * 1.8);
    else if (c.wy > hi) c.wy = Math.max(hi, c.wy - dt * 1.8);
    c.stateT -= dt;
    if (done || c.stateT <= 0) {
      if (Math.random() < 0.35) {
        c.state = 'landed'; c.stateT = rand(3, 8);
        var sp = landSpot(world, c);
        if (sp) { c.wx = sp.x; c.wz = sp.z; c.landY = sp.y; }
        else { c.wx = c.tx; c.wz = c.tz; c.landY = null; }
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
    var bed = soilY(world, c.wx, c.wz);
    var surf = bed + depth;
    /* 수면에 딱 붙어 떠 보이지 않게 — 수면에서 22cm 아래까지만 */
    c.ty = clamp(c.ty, bed + 0.22, Math.max(bed + 0.24, surf - 0.22));
    c.wy += (c.ty - c.wy) * Math.min(1, dt * 2);
    if (Math.random() < dt * 0.8) world.bubbleAt(c.wx, c.wy + 0.2, c.wz);
    /* 물고기가 바닥을 쪼아 작은 구멍을 냅니다 */
    if (depth > 0.3 && Math.random() < dt * 0.10) {
      terrain.dig(c.wx, bed - 0.25, c.wz, 0.32);
      world.puff(c.wx, bed - 0.1, c.wz, 4, 0x8f7a5a);
    }
  }

  /* 소금쟁이 — 물 위를 미끄러지듯 딛고 다닙니다(물속으로 잠기지 않음) */
  function updateSkater(world, c, dt) {
    var terrain = world.terrain;
    var depth = terrain.waterAt(c.wx, c.wz);
    if (depth < 0.04) {
      var wp = world.findWaterNear(c.wx, c.wz);
      if (wp) {
        c.tx = wp.x; c.tz = wp.z;
        turnTo(c, c.tx, c.tz, dt, 3.2);
        moveToward(c, dt, 0.75);
        c.anim = 'walk';
        c.wy += (terrain.heightAt(c.wx, c.wz) - c.wy) * Math.min(1, dt * 6);
      } else { c.anim = 'idle'; }
      return;
    }
    c.anim = 'walk';
    if (c.stateT > 0) c.stateT -= dt;
    if (c.stateT <= 0 || Math.hypot(c.tx - c.wx, c.tz - c.wz) < 0.12) {
      pickTarget(world, c); c.stateT = rand(1.6, 3.6);
    }
    turnTo(c, c.tx, c.tz, dt, 3.4);
    moveToward(c, dt, 0.62 * (c.sp.art.s || 1));
    /* 수면에 발을 딛습니다 — 살짝 띄우고 잔물결 */
    var sy = terrain.heightAt(c.wx, c.wz) + 0.012 + Math.sin(c.t * 3.1) * 0.006;
    c.wy += (sy - c.wy) * Math.min(1, dt * 8);
    c.ty = c.wy;
    if (Math.random() < dt * 1.5) world.ripple(c.wx, c.wy, c.wz);
  }

  function updatePerched(world, c, dt) {
    if (c.stateT > 0) c.stateT -= dt;
    if (c.state === 'fly') {
      c.anim = 'fly';
      turnTo(c, c.tx, c.tz, dt, 3);
      var done = moveToward(c, dt, 1.2);
      if (done) { c.state = 'perch'; c.stateT = rand(3, 8); }
      return;
    }
    if (c.hasPerch) {
      c.anim = 'perch';
      c.wy += (c.ty - c.wy) * Math.min(1, dt * 3);
    } else {
      /* 앉을 나무가 없으면 땅에 내려앉아 있다 */
      c.anim = 'idle';
      var g = groundY(world, c.wx, c.wz);
      c.ty = g;
      c.wy += (g - c.wy) * Math.min(1, dt * 5);
    }
    if (c.stateT <= 0) { c.state = 'fly'; c.stateT = rand(2, 5); pickTarget(world, c); }
  }

  /* 땅속 생물 — 실제로 3D 흙을 파내며 지나갑니다 */
  function updateBurrower(world, c, dt) {
    if (c.sp.art.form === 'worm') return updateWorm(world, c, dt);
    var terrain = world.terrain;
    var mole = c.sp.art.form === 'mammal';
    var rad = (mole ? 0.34 : 0.11) * (c.sp.art.s || 1);
    c.anim = 'burrow';
    c.stateT -= dt;
    if (c.stateT <= 0 || Math.hypot(c.tx - c.wx, c.tz - c.wz) < 0.15) { pickTarget(world, c); c.stateT = rand(3, 7); }
    turnTo(c, c.tx, c.tz, dt, 2);
    moveToward(c, dt, 0.42 * (c.sp.art.s || 1));
    /* 지표 아래를 벗어나지 않고, 뚫린 굴에서는 바닥에 붙어 다닙니다 */
    var surf = groundY(world, c.wx, c.wz);
    var gy = c.wy;
    if (!terrain.solid(Math.floor(c.wx / CELL), Math.floor(c.wy / CELL), Math.floor(c.wz / CELL))) {
      var floorY = soilFloor(terrain, c.wx, c.wy - rad * 0.4, c.wz, 1.3);
      if (floorY != null) {
        var drop = c.wy - floorY;
        if (drop > 0.02 && drop < 0.85) gy = floorY + rad * 1.05;
        else if (drop >= 0.85) gy = c.wy - dt * 0.4;
      }
    }
    c.ty = clamp(gy, 0.8, surf - rad * 2.4);
    if (c.ty < 0.9) c.ty = 0.9;
    c.wy += (c.ty - c.wy) * Math.min(1, dt * 1.6);
    c.floorY = soilFloor(terrain, c.wx, c.wy - rad * 0.5, c.wz, 1.6);
    /* 몸이 지나가는 자리를 실제로 파냅니다 */
    c.digT -= dt;
    if (c.digT <= 0) {
      c.digT = mole ? 0.52 : 0.40;
      if (terrain.solid(Math.floor(c.wx / CELL), Math.floor(c.wy / CELL), Math.floor(c.wz / CELL))) {
        terrain.dig(c.wx, c.wy, c.wz, rad + 0.16);
        world.puff(c.wx, c.wy, c.wz, 2, 0x7a5f42);
        if (world.hooks.onDig) world.hooks.onDig(c);
      }
    }
    /* 가끔 지표로 올라와 흙무덤을 만듭니다 (두더지) */
    c.surfaceT -= dt;
    if (c.surfaceT <= 0 && c.wy > groundY(world, c.wx, c.wz) - 1.0) {
      c.surfaceT = rand(24, 48);
      if (c.sp.art.form === 'mammal') {
        var g2 = groundY(world, c.wx, c.wz);
        terrain.fill(c.wx, g2 + CELL * 0.2, c.wz, 0.55, T.M.soil);
        world.puff(c.wx, g2 + 0.2, c.wz, 8, 0x6d4f33);
        c.wy = g2 + 0.3;
        c.moundT = 3;
        if (world.hooks.onMound) world.hooks.onMound(c);
      }
    }
  }

  /* 머리 아래에서 처음 만나는 흙의 윗면 — 굴 바닥 높이 */
  function soilFloor(T2, x, y, z, maxDrop) {
    var cx = clamp(Math.floor(x / CELL), 0, T.NX - 1), cz = clamp(Math.floor(z / CELL), 0, T.NZ - 1);
    var cy = Math.floor(y / CELL);
    var n = Math.ceil(maxDrop / CELL);
    for (var k = 0; k <= n; k++) {
      var yy = cy - k;
      if (yy < 0) return 0;
      if (T2.solid(cx, yy, cz)) return (yy + 1) * CELL;
    }
    return null;
  }

  /* 머리 위에서 처음 만나는 흙의 아랫면 — 굴 천장 높이 */
  function soilCeil(T2, x, y, z, maxRise) {
    var cx = clamp(Math.floor(x / CELL), 0, T.NX - 1), cz = clamp(Math.floor(z / CELL), 0, T.NZ - 1);
    var cy = Math.floor(y / CELL);
    var n = Math.ceil(maxRise / CELL);
    for (var k = 0; k <= n; k++) {
      var yy = cy + k;
      if (yy >= T.NY) return null;
      if (T2.solid(cx, yy, cz)) return yy * CELL;
    }
    return null;
  }

  /* ── 지렁이 ─────────────────────────────────────────────
     마디 몸통이 머리가 지나온 굴길을 따라 늘었다 줄었다 하며 기어갑니다.
     흙에서는 굵은 몸이 지나갈 만큼만 파고, 이미 뚫린 굴·방에서는 바닥에 붙어
     벽을 피해 갑니다. 지표 위로는 올라오지 않습니다. */
  function updateWorm(world, c, dt) {
    var T2 = world.terrain;
    var s = c.sp.art.s || 1;
    var rad = 0.086 * 1.05 * s;
    c.anim = 'burrow';
    if (c.wYaw == null) c.wYaw = c.group.rotation.y || rand(0, TAU);
    if (c.wGoalYaw == null) c.wGoalYaw = c.wYaw;
    if (!c.trail) c.trail = [];
    if (c.wDepth == null) c.wDepth = rand(0.75, 1.35);

    /* 방향 — 조금씩 틀고, 가끔 크게 돌며 잠시 멈춥니다 */
    c.stateT -= dt;
    if (c.stateT <= 0) {
      c.stateT = rand(2.0, 4.4);
      c.wGoalYaw = c.wYaw + rand(-1.6, 1.6);
      if (Math.random() < 0.18) c.pauseT = rand(0.6, 1.8);
      if (Math.random() < 0.35) c.wDepth = clamp(c.wDepth + rand(-0.35, 0.35), 0.6, 2.0);
    }
    var turn = ((c.wGoalYaw - c.wYaw + Math.PI * 3) % TAU) - Math.PI;
    c.wYaw += clamp(turn, -dt * 1.0, dt * 1.0);

    /* 몸을 늘이고 줄이며 기어가기 (환대가 머리 쪽에서 꼬리로 물결처럼) */
    c.wig = (c.wig || 0) + dt * 2.4;
    var surge = 0.35 + 0.65 * Math.max(0, Math.sin(c.wig));
    var speed = 0.30 * s * surge;
    if (c.pauseT > 0) { c.pauseT -= dt; speed *= 0.10; }

    var fx = Math.sin(c.wYaw), fz = Math.cos(c.wYaw);
    var nx = c.wx + fx * speed * dt, nz = c.wz + fz * speed * dt;
    var lim = 1.15;
    if (nx < lim || nx > W - lim) { nx = clamp(nx, lim, W - lim); c.wGoalYaw = c.wYaw + (nx <= lim ? 1.1 : -1.1); }
    if (nz < lim || nz > D - lim) { nz = clamp(nz, lim, D - lim); c.wGoalYaw = c.wYaw + (nz <= lim ? 1.1 : -1.1); }

    /* 높이 — 흙 속에서는 지금 깊이를 그대로 따라 수평으로 나아가고,
       뚫린 굴·방에서는 바닥에 붙습니다. 지표 위로는 올라오지 않습니다. */
    var surf = T2.soilAt ? T2.soilAt(nx, nz) : T2.heightAt(nx, nz);
    var yTop = Math.max(1.0, surf - 0.55);   /* 파낸 굴이 지표를 뚫지 않을 만큼만 올라갑니다 */
    var headSolid = T2.solid(Math.floor(nx / CELL), Math.floor(c.wy / CELL), Math.floor(nz / CELL));
    var wantY = c.wy, vRate = 0.35;
    if (headSolid) {
      /* 흙을 파며 지나가는 중 — 같은 깊이를 유지합니다 */
      if (c.wy > yTop) wantY = yTop;
      if (c.wy < 1.05) wantY = 1.05;
    } else {
      var floorY = soilFloor(T2, nx, c.wy - rad * 0.6, nz, 3.0);
      var ceilY = soilCeil(T2, nx, c.wy + rad * 0.6, nz, 3.0);
      if (floorY != null && ceilY != null && (ceilY - floorY) < 0.62) {
        wantY = (floorY + ceilY) * 0.5;      /* 지나온 좁은 굴 — 가운데로 */
      } else if (floorY != null) {
        wantY = floorY + rad * 1.15;         /* 뚫린 굴·방 — 바닥에 붙어 기기 */
      } else if (ceilY != null) {
        wantY = ceilY - rad * 1.5;
      } else {
        wantY = surf - Math.max(0.8, c.wDepth);
      }
      var drop = c.wy - wantY;
      if (drop > 0.55) { vRate = 0.85; speed *= 0.45; }
    }
    wantY = clamp(wantY, 0.85, yTop);
    var ny = c.wy + clamp(wantY - c.wy, -dt * vRate, dt * vRate);

    c.wx = nx; c.wz = nz; c.wy = ny;

    /* 흙을 만나면 몸이 지나갈 만큼만 파면서 갑니다.
       머리뿐 아니라 몸통이 지나온 자리도 한 번씩 훑어, 굽은 곳에서 몸이 벽에 걸리지 않게. */
    var tr = c.trail;
    c.digT -= dt;
    if (c.digT <= 0) {
      c.digT = 0.45;
      c.digAlt = (c.digAlt || 0) + 1;
      var digs = 1;
      var targets = [{ x: nx, y: ny, z: nz }];
      if (tr.length > 4) {
        var backD = c.digAlt % 2 ? 0.55 : 0.95, acc2 = 0, jj = tr.length - 1, px2 = nx, pz2 = nz, py2 = ny;
        while (jj >= 0 && acc2 < backD) {
          var q = tr[jj];
          acc2 += Math.abs(q.x - px2) + Math.abs(q.z - pz2) + Math.abs(q.y - py2);
          px2 = q.x; pz2 = q.z; py2 = q.y;
          jj--;
        }
        targets.push({ x: px2, y: py2, z: pz2 });
      }
      for (var dt2 = 0; dt2 < targets.length; dt2++) {
        var tg = targets[dt2];
        if (T2.solid(Math.floor(tg.x / CELL), Math.floor(tg.y / CELL), Math.floor(tg.z / CELL))) {
          T2.dig(tg.x, tg.y, tg.z, rad + 0.22);
          world.puff(tg.x, tg.y, tg.z, 2, 0x7a5f42);
          if (dt2 === 0 && world.hooks.onDig) world.hooks.onDig(c);
          break;
        }
      }
    }

    /* 지나온 길을 남깁니다 — 몸통 마디가 이 길을 따라 붙습니다 */
    var last = tr.length ? tr[tr.length - 1] : null;
    if (!last || (nx - last.x) * (nx - last.x) + (ny - last.y) * (ny - last.y) + (nz - last.z) * (nz - last.z) > 0.0022) {
      tr.push({ x: nx, y: ny, z: nz });
      if (tr.length > 64) tr.shift();
    }
    c.ty = ny;
    c.floorY = soilFloor(T2, c.wx, c.wy - rad * 0.5, c.wz, 1.6);
  }

  /* 땅속 생물의 접지 그림자를 굴 바닥에 붙입니다 */
  function underShadow(c, g) {
    var sh = g.userData.shadow;
    if (!sh) return;
    if (c.floorY == null) { sh.visible = false; return; }
    sh.visible = true;
    sh.position.y = c.floorY - g.position.y + 0.012;
  }

  /* 지렁이 몸통 — 머리가 지나온 길 위에 마디를 늘어놓고 물결을 줍니다 */
  var _wZ = null;
  function animateWorm(c, dt) {
    var g = c.group, parts = g.userData.parts || {};
    var segs = parts.segs;
    if (!segs || !segs.length) return;
    var LEN = (g.userData.wormLen || 1.3) * (g.scale.y || 1);
    var n = segs.length;
    var segLen = LEN / (n - 1);
    var tr = c.trail || [];

    /* 머리에서 꼬리로 거슬러 가며 길 위의 점들을 모읍니다 */
    var ptsX = [c.wx], ptsY = [c.wy], ptsZ = [c.wz], ptsD = [0];
    var d = 0, prevX = c.wx, prevY = c.wy, prevZ = c.wz;
    for (var j = tr.length - 1; j >= 0 && d < LEN + 0.5; j--) {
      var p2 = tr[j];
      var sl = Math.sqrt((p2.x - prevX) * (p2.x - prevX) + (p2.y - prevY) * (p2.y - prevY) + (p2.z - prevZ) * (p2.z - prevZ));
      if (sl < 1e-4) continue;
      d += sl;
      ptsX.push(p2.x); ptsY.push(p2.y); ptsZ.push(p2.z); ptsD.push(d);
      prevX = p2.x; prevY = p2.y; prevZ = p2.z;
    }
    var lastD = ptsD[ptsD.length - 1];

    if (!_wZ) _wZ = new THREE.Vector3(0, 0, 1);
    var axis = new THREE.Vector3(), tan = new THREE.Vector3();
    var amp = 0.052 * (g.scale.y || 1);
    for (var i = 0; i < n; i++) {
      var m = segs[i];
      var want = i * segLen;
      var x, y, z;
      if (want > lastD) {
        /* 길이 짧으면 마지막 방향으로 곧게 */
        var lx = ptsX[ptsX.length - 1], lz = ptsZ[ptsZ.length - 1], ly = ptsY[ptsY.length - 1];
        var dxs = lx - ptsX[ptsX.length - 2] || 0, dzs = lz - ptsZ[ptsZ.length - 2] || 1;
        var dl = Math.hypot(dxs, dzs) || 1;
        x = lx + dxs / dl * (want - lastD); y = ly; z = lz + dzs / dl * (want - lastD);
      } else {
        var k2 = 1;
        while (k2 < ptsD.length - 1 && ptsD[k2] < want) k2++;
        var d0 = ptsD[k2 - 1], d1 = ptsD[k2];
        var f = d1 > d0 ? (want - d0) / (d1 - d0) : 0;
        x = ptsX[k2 - 1] + (ptsX[k2] - ptsX[k2 - 1]) * f;
        y = ptsY[k2 - 1] + (ptsY[k2] - ptsY[k2 - 1]) * f;
        z = ptsZ[k2 - 1] + (ptsZ[k2] - ptsZ[k2 - 1]) * f;
      }
      /* 물결 — 머리에서 꼬리로 흐르는 사인파, 끝으로 갈수록 잦아듭니다 */
      var tp = i / (n - 1);
      var sway = Math.sin(c.wig * 1.5 - i * 0.62) * amp * Math.sin(Math.PI * Math.min(1, tp * 1.25));
      if (i > 0) {
        /* 진행 방향에 수직으로 */
        var pa = Math.max(0, want - segLen), pb = Math.min(lastD, want + segLen);
        var ax2 = 0, az2 = 0, ka = 1, kb = 1;
        while (ka < ptsD.length - 1 && ptsD[ka] < pa) ka++;
        while (kb < ptsD.length - 1 && ptsD[kb] < pb) kb++;
        ax2 = ptsX[kb] - ptsX[ka - 1]; az2 = ptsZ[kb] - ptsZ[ka - 1];
        var al = Math.hypot(ax2, az2) || 1;
        x += -az2 / al * sway; z += ax2 / al * sway;
        y += Math.sin(c.wig * 1.5 - i * 0.62 + 1.2) * amp * 0.25;
      }
      m.position.set(x - c.wx, y - c.wy, z - c.wz);
      /* 마디의 긴 축을 진행 방향에 맞춥니다 */
      var i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      axis.set(segs[i1].position.x - segs[i0].position.x,
        segs[i1].position.y - segs[i0].position.y,
        segs[i1].position.z - segs[i0].position.z);
      if (axis.lengthSq() < 1e-8) axis.set(0, 0, -1);
      axis.normalize();
      tan.copy(axis);
      if (i === 0) tan.negate();  /* 머리는 앞쪽을 보도록 */
      m.quaternion.setFromUnitVectors(_wZ, tan);
      if (i === 0 && g.userData.parts && g.userData.parts.face) {
        var face = g.userData.parts.face;
        face.position.copy(m.position);
        face.quaternion.copy(m.quaternion);
        face.translateZ(0.078);
      }
    }
  }

  /* ── 애니메이션 ────────────────────────────────────── */
  /* ── 표정 · 호흡 ───────────────────────────────────────
     깜박임, 기분 좋을 때 눈웃음(∩∩), 먹이 먹을 때 볼 빵빵,
     잠들면 느린 숨쉬기. 모든 생물에 공통으로 겁니다. */
  function faceTick(c, parts, dt) {
    var eyes = parts.eyes, happy = parts.happy;
    if (c.blink == null) c.blink = 0;
    if (c.nextBlink == null) c.nextBlink = rand(2, 6);
    if (c.blink > 0) {
      c.blink = Math.max(0, c.blink - dt);
    } else {
      c.nextBlink -= dt;
      if (c.nextBlink <= 0) { c.blink = 0.17; c.nextBlink = rand(2.4, 6.4); }
    }
    var closed = 0;
    if (c.blink > 0) closed = Math.sin(Math.PI * clamp(1 - c.blink / 0.17, 0, 1));
    /* 쓰다듬을 때는 눈웃음 */
    var squint = clamp((c.pet > 0 ? 0.75 : 0) + (c.heart > 0 ? 0.5 : 0) + (c.mood === 'happy' ? 0.4 : 0), 0, 1);
    if (eyes) {
      eyes.visible = squint < 0.5;
      if (eyes.visible) eyes.scale.y = 1 - 0.94 * closed;
    }
    if (happy) {
      happy.visible = squint >= 0.5;
      if (happy.visible) happy.scale.y = 0.55 + 0.45 * squint;
    }
    /* 볼주머니 */
    var puffs = parts.cheeks;
    if (puffs && puffs.length) {
      var want = (c.anim === 'eat' || c.eatDrop) ? 1 : 0;
      c.cheekK = c.cheekK == null ? 0 : c.cheekK + (want - c.cheekK) * Math.min(1, dt * 9);
      var ps = Math.max(0.001, c.cheekK) * (1 + Math.sin(c.t * 15) * 0.10);
      puffs.forEach(function (pu) {
        pu.visible = c.cheekK > 0.05;
        if (pu.visible) pu.scale.copy(pu.userData.base).multiplyScalar(ps);
      });
    }
    /* 귀 까딱 */
    if (parts.ears && parts.ears.length) {
      parts.ears.forEach(function (e, i) {
        if (!e.userData.b0) e.userData.b0 = e.rotation.z;
        e.rotation.z = e.userData.b0 + Math.sin(c.t * 1.7 + i * 1.9 + c.phase) * 0.07 + (c.startle > 0 ? 0.16 : 0);
      });
    }
    /* 숨쉬기 — 잠들면 느리고 크게 */
    var body = parts.body;
    if (body && body.scale) {
      if (!body.userData.b0) body.userData.b0 = body.scale.clone();
      var b0 = body.userData.b0;
      var amp = c.sleeping ? 0.045 : 0.016;
      var rate = c.sleeping ? 1.1 : 2.1;
      var k2 = 1 + Math.sin(c.t * rate + c.phase) * amp;
      body.scale.set(b0.x * (1 + (k2 - 1) * 0.5), b0.y * k2, b0.z * (1 + (k2 - 1) * 0.5));
    }
  }

  /* 나는 생물의 그림자 — 몸 아래 허공이 아니라 그 밑 땅 위에 그립니다.
     높이 뜰수록 넓고 흐려지고, 너무 높으면 사라집니다. */
  function groundShadow(world, c) {
    var sh = c.groundShadow;
    if (!sh) return;
    var gy = groundY(world, c.wx, c.wz);
    /* 물 위라면 물 표면에 그림자가 집니다 */
    var wd = world.terrain.waterAt ? world.terrain.waterAt(c.wx, c.wz) : 0;
    if (wd > 0.04) gy += wd;
    var alt = c.group.position.y - gy;
    if (alt < -0.35 || alt > 5.5) { sh.visible = false; return; }
    sh.visible = true;
    sh.position.set(c.wx, gy + 0.028, c.wz);
    var k = clamp(1 - alt / 5.0, 0.15, 1);
    sh.material.opacity = 0.42 * k;
    /* 몸 크기에 맞춰 그립니다 — 높이 뜨면 조금 넓어지고 흐려집니다(화면을 덮던 큰 그림자 방지) */
    var k2 = clamp((c.group.userData.baseScale || c.group.scale.x || 1) * 0.55 *
      (1 + Math.min(Math.max(alt, 0), 4) * 0.12), 0.22, 1.25);
    sh.scale.set(k2, k2, 1);
  }

  function animate(world, c, dt) {
    var g = c.group, parts = g.userData.parts || {};
    var form = c.sp.art.form;
    var t = c.t;
    faceTick(c, parts, dt);
    if (form === 'worm') {
      g.position.set(c.wx, c.wy, c.wz);
      g.rotation.set(0, 0, 0);
      animateWorm(c, dt);
      underShadow(c, g);
      return;
    }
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
      if (parts.body) {
        var fb0 = parts.body.userData.b0;
        if (fb0) parts.body.scale.y = fb0.y * (1 + Math.sin(t * 4 + c.phase) * 0.05);
      }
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
      /* 땅속 — 옆으로 눕히지 않고, 몸통 한가운데가 굴 가운데에 오도록 낮춥니다 */
      g.rotation.z = 0;
      var lift = { mammal: 0.30, ant: 0.10, beetle: 0.11, cricket: 0.11, ladybug: 0.11,
        firefly: 0.11, longhorn: 0.11, waterbeetle: 0.11, snail: 0.10, salamander: 0.09 }[form];
      if (lift == null) lift = 0.10;
      g.position.y = c.wy - lift * (g.scale.y || 1);
      underShadow(c, g);
    }
    if (c.sleeping) g.position.y -= 0.02;
    if (c.groundShadow) groundShadow(world, c);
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
    rebuildPlant: rebuildPlant, spec: spec, initData: initData, groundY: groundY,
    stageScale: stageScale, STAGE_GROW: STAGE_GROW
  };
}(typeof window !== 'undefined' ? window : this));
