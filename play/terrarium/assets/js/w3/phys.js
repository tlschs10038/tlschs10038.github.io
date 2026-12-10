/* 작은 생태계 3D — 물리
 * 좌표를 고정해 두지 않고, 먹이·알·소품·작은 돌이 실제로 중력을 받아
 * 떨어지고 튀고 경사를 굴러 내려가며 물에서는 뜨고 가라앉습니다.
 *
 * 지형은 0.5m 복셀 칸이지만 충돌은 값싼 두 가지로 처리합니다.
 *  1) 부드러운 지표 높이(terrain.groundAt) — 바닥에 닿았는지
 *  2) 칸 고체 판정(terrain.solid) — 흙 속에 파묻혔는지
 * 몸체는 낙하·바운스·경사 굴림·물 부력/저항을 스스로 계산하고,
 * mesh 가 있으면 그 위치를 따라 옮겨 줍니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var T = root.W3Terrain;
  var CELL = T.CELL, NX = T.NX, NZ = T.NZ, NY = T.NY, WX = T.W, WZ = T.D;

  var G = 9.7;                     // 중력 가속도(세계 단위/s²)
  var bodies = [];
  var MAX_BODIES = 180;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  var _axis = null;

  function groundAt(ter, x, z) {
    /* 눈에 보이는 등위면(surfCol)으로 바닥을 잡습니다 — 칸 높이 어림값만 쓰면
       병 가장자리·비탈에서 먹이·알이 보이는 흙 위가 아니라 그 위에 떠 멈춥니다. */
    return ter.soilAt ? ter.soilAt(x, z) : ter.groundAt(x, z);
  }

  function waterTop(ter, x, z) {
    var cx = clamp(Math.floor(x / CELL), 0, NX - 1);
    var cz = clamp(Math.floor(z / CELL), 0, NZ - 1);
    var w = ter.water[cz * NX + cx];
    return w > 0 ? w * CELL : 0;
  }

  function solidAt(ter, x, y, z) {
    return ter.solid(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL));
  }

  /* 그 자리의 실제 복셀 기둥 꼭대기 — 부드러운 높이(groundAt)가 어긋날 때도
     물체가 흙 속으로 꺼지지 않도록 더 높은 쪽을 바닥으로 씁니다 */
  function solidTop(ter, x, z) {
    var cx = clamp(Math.floor(x / CELL), 0, NX - 1);
    var cz = clamp(Math.floor(z / CELL), 0, NZ - 1);
    var top = ter.colTop(cx, cz);
    return top < 0 ? 0 : (top + 1) * CELL;
  }

  /* 지표의 기울기(높이 차 / 거리) — 경사면 굴러떨어짐에 씁니다 */
  function slopeAt(ter, x, z, e) {
    e = e || 0.2;
    var gx = (groundAt(ter, x + e, z) - groundAt(ter, x - e, z)) / (2 * e);
    var gz = (groundAt(ter, x, z + e) - groundAt(ter, x, z - e)) / (2 * e);
    return { gx: gx, gz: gz, len: Math.sqrt(gx * gx + gz * gz) };
  }

  /* ── 몸체 ───────────────────────────────────────────────
   * y      : 몸체의 ‘바닥’ 높이 (충돌 판정 기준)
   * yOff   : mesh 를 그릴 때 더할 값 (group 원점이 바닥 위에 있을 때)
   * r      : 반지름(공 모양) — y + r 이 중심
   * density: 1보다 가벼우면 물에 뜨고, 무거우면 가라앉습니다
   * friction: 정지 마찰 tan(각) — 이보다 완만한 경사에서는 멈춰 있습니다
   */
  function add(world, o) {
    if (!o || !o.mesh) return null;
    var b = {
      kind: o.kind || 'food', mesh: o.mesh, yOff: o.yOff || 0,
      x: o.x, y: o.y, z: o.z,
      vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
      r: o.r != null ? o.r : 0.1,
      rest: o.rest != null ? o.rest : 0.42,
      density: o.density != null ? o.density : 1.15,
      friction: o.friction != null ? o.friction : 0.9,
      sink: o.sink || 0,
      noRoll: !!o.noRoll, spin: !!o.spin,
      footprint: o.footprint || 0,
      onImpact: o.onImpact || null, onSettle: o.onSettle || null,
      onWater: o.onWater || null, tick: o.tick || null,
      data: o.data || null,
      age: 0, bounces: 0, onGround: false, sleeping: false, sleepT: 0,
      wasWet: false, done: false
    };
    bodies.push(b);
    if (bodies.length > MAX_BODIES) {
      for (var i = 0; i < bodies.length; i++) {
        if (bodies[i].data && bodies[i].data.transient) { bodies.splice(i, 1); break; }
      }
      if (bodies.length > MAX_BODIES) bodies.shift();
    }
    return b;
  }

  function remove(b) {
    if (!b) return;
    b.done = true;
    var i = bodies.indexOf(b);
    if (i >= 0) bodies.splice(i, 1);
  }
  function removeByMesh(mesh) {
    for (var i = bodies.length - 1; i >= 0; i--) if (bodies[i].mesh === mesh) { bodies[i].mesh = null; bodies.splice(i, 1); }
  }
  function clear() { bodies.length = 0; }
  function list() { return bodies.slice(); }
  function count() { return bodies.length; }

  /* 무게중심이 물에 잠긴 정도 — 0이면 공기, 1이면 푹 잠김 */
  function wetness(ter, b) {
    var wl = waterTop(ter, b.x, b.z);
    if (wl <= 0) return 0;
    var low = b.y, high = b.y + Math.max(0.06, b.r * 2);
    if (wl <= low) return 0;
    return clamp((wl - low) / (high - low), 0, 1);
  }

  /* ── 한 걸음 ────────────────────────────────────────── */
  function step(world, dt) {
    if (!world || !world.terrain || !bodies.length) return;
    var ter = world.terrain;
    dt = Math.min(0.045, Math.max(0.001, dt));
    for (var i = bodies.length - 1; i >= 0; i--) {
      var b = bodies[i];
      if (b.done || !b.mesh) { bodies.splice(i, 1); continue; }
      if (b.sleeping) {
        if (b.tick) b.tick(b, dt, world);
        continue;
      }
      b.age += dt;

      var wet = wetness(ter, b);
      var sub = wet > 0.02;
      if (sub && !b.wasWet) {
        b.wasWet = true;
        if (world.splash) {
          for (var s = 0; s < 4; s++) {
            world.splash.spawn(b.x + rand(-0.1, 0.1), waterTop(ter, b.x, b.z) + 0.02, b.z + rand(-0.1, 0.1),
              rand(-0.4, 0.4), rand(0.8, 1.7), rand(-0.4, 0.4), rand(0.35, 0.7), 0xcfeef7, -8);
          }
        }
        if (b.onWater) b.onWater(b, world);
      } else if (!sub && b.wasWet) {
        b.wasWet = false;
      }

      /* 중력 · 부력 */
      var g = -G;
      if (sub) {
        /* 잠긴 만큼 밀어 올립니다 — 가벼운 것은 뜨고, 무거운 것은 천천히 가라앉습니다 */
        var lift = b.density < 1 ? G * 1.35 * wet : G * 0.80 * wet;
        g += lift;
        /* 물의 저항 — 무거운 것이든 가벼운 것이든 크게 감속합니다 */
        var dragK = b.density < 1 ? 0.0035 : 0.02;
        var kd = Math.pow(dragK, dt);
        b.vx *= kd; b.vz *= kd; b.vy *= Math.pow(0.06, dt);
      }
      b.vy += g * dt;
      if (b.vy < -24) b.vy = -24;
      if (b.vy > 12) b.vy = 12;

      /* 가로 이동 */
      var px = b.x, pz = b.z;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      /* 유리병 벽 */
      if (b.x < 0.32) { b.x = 0.32; b.vx = Math.abs(b.vx) * 0.35; }
      else if (b.x > WX - 0.32) { b.x = WX - 0.32; b.vx = -Math.abs(b.vx) * 0.35; }
      if (b.z < 0.32) { b.z = 0.32; b.vz = Math.abs(b.vz) * 0.35; }
      else if (b.z > WZ - 0.32) { b.z = WZ - 0.32; b.vz = -Math.abs(b.vz) * 0.35; }

      /* 세로 이동 */
      b.y += b.vy * dt;

      /* 바닥 충돌 */
      var gy = groundAt(ter, b.x, b.z);
      if (b.footprint > 0.04) {
        /* 소품은 발자국 전체에서 가장 낮은 표면을 씁니다(한쪽이 뜨지 않게) */
        gy = Math.min(gy, ter.surfaceMin(b.x, b.z, b.footprint, 5));
      }
      if (b.y <= gy + 0.001) {
        var impact = -b.vy;
        b.y = gy - b.sink;
        if (impact > 0.5) {
          b.bounces++;
          b.vy = impact * b.rest * (sub ? 0.25 : 1);
          if (b.vy < 0.55 || b.bounces > 3) b.vy = 0;
          if (b.onImpact) b.onImpact(b, world, impact);
        } else {
          b.vy = 0;
        }
        b.onGround = true;
        b.sleepT = 0;
        /* 경사면이 정지 마찰보다 가파르면 아래로 굴러 내려갑니다 */
        var sl = slopeAt(ter, b.x, b.z, Math.max(0.16, b.r * 1.4));
        if (!b.noRoll && sl.len > b.friction) {
          var kAcc = sub ? 0.22 : 0.92;
          b.vx += -G * sl.gx / (1 + sl.len * sl.len) * kAcc * dt;
          b.vz += -G * sl.gz / (1 + sl.len * sl.len) * kAcc * dt;
          b.sleepT = 0;
        } else {
          /* 완만한 곳 — 마찰로 곧 멈춥니다 */
          var kf = Math.pow(sub ? 0.004 : 0.02, dt);
          b.vx *= kf; b.vz *= kf;
          if (Math.abs(b.vx) < 0.045) b.vx = 0;
          if (Math.abs(b.vz) < 0.045) b.vz = 0;
        }
      } else {
        b.onGround = false;
        if (!sub) {
          /* 공기 저항은 아주 조금 */
          var ka = Math.pow(0.55, dt);
          b.vx *= ka; b.vz *= ka;
        }
      }

      /* 흙 속에 파묻히면(메우기·흙더미·복셀 굴곡) 위로 밀어 올립니다 — 작은 먹이·알만 */
      if (!(b.footprint > 0.04) && solidAt(ter, b.x, b.y + Math.min(0.12, b.r * 0.5), b.z)) {
        var top = solidTop(ter, b.x, b.z);
        if (top > b.y - 0.02) {
          b.y = top;
          if (b.vy < 0) b.vy = 0;
          b.onGround = true;
        }
      }

      /* 굴러가는 모습 — 이동 방향에 수직인 축으로 회전 */
      if (b.spin) {
        var sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
        if (sp > 0.02 && b.mesh.rotateOnWorldAxis) {
          if (!_axis) _axis = new THREE.Vector3();
          _axis.set(b.vz, 0, -b.vx).normalize();
          b.mesh.rotateOnWorldAxis(_axis, sp / Math.max(0.05, b.r) * dt);
        }
      }

      /* mesh 따라가기 */
      b.mesh.position.set(b.x, b.y + b.yOff, b.z);

      /* 멈춤 — 바닥에서 거의 안 움직이면 잠들어 계산을 아낍니다 */
      if (b.onGround && Math.abs(b.vx) + Math.abs(b.vz) + Math.abs(b.vy) < 0.16) {
        b.sleepT += dt;
        if (b.sleepT > 0.35) {
          b.vx = 0; b.vz = 0; b.vy = 0;
          b.sleeping = true;
          if (b.onSettle) b.onSettle(b, world);
        }
      }
      if (b.tick) b.tick(b, dt, world);
      if (px !== b.x || pz !== b.z) b.data && (b.data.moved = true);
    }
  }

  /* ── 지형 안식각(무너짐) ────────────────────────────────
   * 너무 가파르게 파낸 절벽은 위쪽 흙이 한 칸씩 미끄러져 내려와
   * 자연스러운 경사로 안정됩니다. 파거나 메운 자리 주변만 손대므로
   * 처음 만든 지형의 병 가장자리는 흐트러지지 않습니다. */
  function slump(ter, world, budget) {
    if (!ter || !ter.loose) return 0;
    budget = budget || 2;
    var biome = biomeIdOf(ter);
    /* 사막 모래는 더 쉽게, 암반은 거의 안 무너집니다 */
    var maxDrop = biome === 'desert' ? 1.05 : biome === 'snow' ? 1.15 : 1.45;
    var moved = 0;
    var keys = Object.keys(ter.loose);
    if (!keys.length) return 0;
    for (var i = 0; i < keys.length && moved < budget; i++) {
      var key = keys[i];
      var left = ter.loose[key];
      if (left == null) continue;
      var x = key % NX, z = (key - x) / NX;
      ter.loose[key] = left - 1;
      if (ter.loose[key] <= 0) delete ter.loose[key];
      if (x < 1 || x >= NX - 1 || z < 1 || z >= NZ - 1) continue;
      var top = ter.colTop(x, z);
      if (top < 2 || top > NY - 3) continue;
      var m = ter.mat[(top * NZ + z) * NX + x];
      /* 암반·점토는 잘 무너지지 않습니다 */
      if (m === 4) continue;
      var best = null, bestDrop = maxDrop;
      for (var k = 0; k < 4; k++) {
        var nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
        var nz = z + (k === 2 ? 1 : k === 3 ? -1 : 0);
        var nTop = ter.colTop(nx, nz);
        var drop = top - nTop;
        if (drop >= bestDrop) { bestDrop = drop; best = { x: nx, z: nz, top: nTop }; }
      }
      if (!best) continue;
      /* 한 칸을 이웃 위로 옮깁니다 */
      ter.mat[(top * NZ + z) * NX + x] = 0;
      ter.mat[((best.top + 1) * NZ + best.z) * NX + best.x] = m === 0 ? 2 : m;
      ter._dirtyCell(x, z);
      ter._dirtyCell(best.x, best.z);
      ter.pendingDig = true;
      moved++;
      /* 무너진 흙먼지 */
      if (world && world.puff) world.puff((x + 0.5) * CELL, (top + 0.2) * CELL, (z + 0.5) * CELL, 2, 0x7a5f42);
      /* 이웃도 계속 살펴봅니다 */
      ter.loose[best.x + NX * best.z] = Math.max(ter.loose[best.x + NX * best.z] || 0, 6);
      ter.loose[x + NX * z] = Math.max(ter.loose[x + NX * z] || 0, 4);
    }
    return moved;
  }

  function biomeIdOf(ter) { return ter.biome || 'forest'; }

  /* 파기·메우기 주변에 ‘무너질 수 있는 기둥’ 표시를 남깁니다 */
  function markLoose(ter, wx, wz, rad) {
    if (!ter) return;
    ter.loose = ter.loose || {};
    var r = Math.max(1, Math.ceil((rad || 0.7) / CELL) + 1);
    var cx = Math.floor(wx / CELL), cz = Math.floor(wz / CELL);
    for (var dz = -r; dz <= r; dz++) {
      for (var dx = -r; dx <= r; dx++) {
        var x = cx + dx, z = cz + dz;
        if (x < 1 || x >= NX - 1 || z < 1 || z >= NZ - 1) continue;
        var key = x + NX * z;
        ter.loose[key] = Math.max(ter.loose[key] || 0, 10);
      }
    }
  }

  root.W3Phys = {
    step: step, add: add, remove: remove, removeByMesh: removeByMesh, clear: clear,
    list: list, count: count, slump: slump, markLoose: markLoose,
    waterTop: waterTop, slopeAt: slopeAt, groundAt: groundAt, solidTop: solidTop, G: G
  };
}(typeof window !== 'undefined' ? window : this));
