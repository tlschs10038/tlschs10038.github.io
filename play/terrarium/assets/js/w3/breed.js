/* 작은 생태계 3D — 교배 · 산란 · 부화 · 유전
 * 우파루마운틴·Pocket Frogs·Bug Lab 처럼 ‘두 마리를 고르면 알이 생기고,
 * 알이 흔들리다 깨서 아기가 나오고, 아기가 자라 다시 어른이 되는’ 고리를 만듭니다.
 *
 *  · 같은 종      → 부모의 색이 섞인 아기 (가끔 알비노·황금·에메랄드·오닉스 변이)
 *  · 다른 종      → 정해진 조합이면 히든 종 알, 아니면 한쪽 종으로 태어남
 *  · 세대(G1→G2→G3)와 부모 혈통을 개체마다 남깁니다
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var T = root.W3Terrain, L = root.W3Life, SIM = root.W3Sim;
  var CELL = T.CELL, WX = T.W, WZ = T.D, WY = T.H;

  var eggs = [];
  var seq = 0;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ── 변이 팔레트 ──────────────────────────────────────── */
  var VARIANTS = {
    albino: { key: 'albino', c: ['#f8f4ec', '#fffcfa', '#d9cfc1'] },
    golden: { key: 'golden', c: ['#e8b93a', '#f9e5a6', '#a87a1e'] },
    emerald: { key: 'emerald', c: ['#2f8a6a', '#9fe0c0', '#175f45'] },
    onyx: { key: 'onyx', c: ['#2c2c32', '#4e4e58', '#121216'] }
  };
  var VARIANT_KEYS = ['albino', 'golden', 'emerald', 'onyx'];
  var VARIANT_CHANCE = { albino: 0.045, golden: 0.035, emerald: 0.028, onyx: 0.022 };

  function hexNum(h) {
    if (typeof h === 'number') return h;
    var s = String(h || '').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    return parseInt(s, 16) || 0x8a8a7a;
  }
  function toHex(n) { return '#' + ('000000' + (n >>> 0).toString(16)).slice(-6); }
  function mixHex(a, b, t) {
    var x = hexNum(a), y = hexNum(b);
    var r = Math.round(((x >> 16) & 255) * (1 - t) + ((y >> 16) & 255) * t);
    var g = Math.round(((x >> 8) & 255) * (1 - t) + ((y >> 8) & 255) * t);
    var bl = Math.round((x & 255) * (1 - t) + (y & 255) * t);
    return toHex((r << 16) | (g << 8) | bl);
  }
  function shade(hex, k) {
    var n = hexNum(hex);
    var r = clamp(Math.round(((n >> 16) & 255) * k), 0, 255);
    var g = clamp(Math.round(((n >> 8) & 255) * k), 0, 255);
    var b = clamp(Math.round((n & 255) * k), 0, 255);
    return toHex((r << 16) | (g << 8) | b);
  }
  function paletteOf(sp, variant) {
    var base = (sp.art.c || ['#8a8a7a', '#d8d0bc', '#4a4a3a']).slice(0, 3);
    if (variant && VARIANTS[variant]) return VARIANTS[variant].c.slice();
    return base;
  }

  /* ── 조합 레시피 ──────────────────────────────────────── */
  function recipes() {
    var D = root.TData;
    return (D && D.HYBRIDS) || [];
  }
  function findRecipe(a, b) {
    var list = recipes();
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if ((r.a === a && r.b === b) || (r.a === b && r.b === a)) return r;
    }
    return null;
  }

  /* ── 교배 상대 고르기 ─────────────────────────────────── */
  function canBreed(c) {
    if (!c || !c.sp) return { ok: false, why: 'none' };
    if (c.hidden) return { ok: false, why: 'hidden' };
    if ((c.stage || 0) < 2) return { ok: false, why: 'young' };
    if ((c.breedCd || 0) > 0) return { ok: false, why: 'cooldown' };
    if ((c.hunger || 0) > 0.62) return { ok: false, why: 'hungry' };
    return { ok: true, why: '' };
  }

  function eggTime(sp) {
    var base = sp && sp.grade === 'legend' ? 110 : sp && sp.grade === 'rare' ? 88 : 70;
    return base;
  }

  /* 두 부모로 어떤 알이 나올지 미리 계산합니다(결과·확률·소요 시간·세대) */
  function plan(world, a, b, opts) {
    opts = opts || {};
    if (!a || !b) return { ok: false, why: 'need2' };
    if (a === b || a.uid === b.uid) return { ok: false, why: 'same' };
    var ca = canBreed(a), cb = canBreed(b);
    if (!ca.ok) return { ok: false, why: ca.why, who: 'a' };
    if (!cb.ok) return { ok: false, why: cb.why, who: 'b' };
    var sa = a.sp, sb = b.sp;
    var same = sa.id === sb.id;
    var rec = findRecipe(sa.id, sb.id);
    var kindOk = sa.kind === sb.kind;
    if (!same && !rec && !kindOk) return { ok: false, why: 'kind' };

    var multi = !!(a.colors && a.colors.length) && !!(b.colors && b.colors.length);
    var ac = (a.colors && a.colors.length ? a.colors : paletteOf(sa, a.variant));
    var bc = (b.colors && b.colors.length ? b.colors : paletteOf(sb, b.variant));
    var colors = [
      mixHex(ac[0], bc[0], 0.5),
      mixHex(ac[1] || ac[0], bc[1] || bc[0], 0.5),
      mixHex(ac[2] || ac[0], bc[2] || bc[0], 0.5)
    ];
    /* 같은 종이면 어머니 쪽 색이 조금 더 진하게 남습니다 */
    if (same && !multi) colors = [mixHex(ac[0], bc[0], 0.42), mixHex(ac[1] || ac[0], bc[1] || bc[0], 0.42), mixHex(ac[2] || ac[0], bc[2] || bc[0], 0.42)];

    var D = root.TData;
    var byId = {};
    (D.SPECIES || []).forEach(function (s) { byId[s.id] = s; });

    var outId = sa.id;
    var hybrid = false, chance = 0;
    if (opts.preview) {
      /* 화면에 ‘예상 결과’를 보여 줄 때 — 주사위를 굴리지 않습니다 */
      if (rec) { hybrid = true; chance = rec.chance; outId = rec.out; }
      else if (!same) { outId = null; }
    } else if (rec) {
      hybrid = true;
      chance = rec.chance;
      outId = opts.force ? rec.out : (Math.random() < chance ? rec.out : (Math.random() < 0.5 ? sa.id : sb.id));
      hybrid = outId === rec.out;
    } else if (!same) {
      outId = opts.force === 'a' ? sa.id : opts.force === 'b' ? sb.id : (Math.random() < 0.5 ? sa.id : sb.id);
    }
    var outSp = outId ? (byId[outId] || sa) : sa;

    /* 희귀 색변이 — 같은 종일 때 조금 더 잘 나옵니다 */
    var vChance = same ? 0.13 : 0.07;
    var variant = null;
    if (opts.preview) variant = null;
    else if (opts.variant !== undefined) variant = opts.variant;
    else if (opts.force && hybrid) variant = null;
    else if (Math.random() < vChance) {
      var acc = 0, r = Math.random();
      for (var i = 0; i < VARIANT_KEYS.length; i++) {
        acc += VARIANT_CHANCE[VARIANT_KEYS[i]] / 0.13 * vChance;
        if (r <= acc) { variant = VARIANT_KEYS[i]; break; }
      }
      if (!variant) variant = 'golden';
    }
    if (variant) colors = paletteOf(outSp, variant);
    if (opts.preview && !same && !rec) colors = [mixHex(ac[0], bc[0], 0.5), mixHex(ac[1] || ac[0], bc[1] || bc[0], 0.5), mixHex(ac[2] || ac[0], bc[2] || bc[0], 0.5)];

    var gen = Math.max(a.gen || 1, b.gen || 1) + 1;
    return {
      ok: true, preview: !!opts.preview, species: outId, either: (!same && !rec) ? [sa.id, sb.id] : null,
      hybrid: hybrid,
      parentA: sa.id, parentB: sb.id,
      chance: hybrid ? chance : (same ? 1 : 1),
      variant: variant, variantChance: vChance, colors: colors, gen: gen,
      time: eggTime(outSp),
      underground: (sa.art.zone === 'under') || (sb.art.zone === 'under'),
      rarity: outSp.grade
    };
  }

  /* ── 알 ──────────────────────────────────────────────── */
  function eggMesh(sp, colors, variant) {
    var g = new THREE.Group();
    var shell = new THREE.Color(colors[0] || '#efe6d2');
    shell.lerp(new THREE.Color('#ffffff'), 0.35);
    var mat = new THREE.MeshStandardMaterial({
      color: shell, roughness: 0.42, metalness: 0.04,
      emissive: new THREE.Color(colors[1] || '#fff6e0').multiplyScalar(0.10), emissiveIntensity: 0.6
    });
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), mat);
    body.scale.set(0.86, 1.22, 0.86);
    body.position.y = 0.19;
    body.castShadow = true;
    g.add(body);
    /* 알맹이 반점 — 부모 색 */
    var spotMat = new THREE.MeshStandardMaterial({ color: colors[2] || '#c9b48a', roughness: 0.7 });
    for (var i = 0; i < 4; i++) {
      var s = new THREE.Mesh(new THREE.SphereGeometry(0.026 + Math.random() * 0.016, 7, 5), spotMat);
      var a = rand(0, Math.PI * 2), b2 = rand(-0.5, 0.9);
      s.position.set(Math.cos(a) * 0.13 * Math.cos(b2), 0.19 + Math.sin(b2) * 0.17, Math.sin(a) * 0.13 * Math.cos(b2));
      s.scale.set(1, 0.5, 1);
      g.add(s);
    }
    /* 금 — 부화가 가까워질수록 드러납니다 */
    var crackMat = new THREE.MeshBasicMaterial({ color: 0x2a2118, transparent: true, opacity: 0 });
    var cracks = new THREE.Group();
    for (var k = 0; k < 3; k++) {
      var c = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.075 + Math.random() * 0.05, 0.005), crackMat);
      var ang = k / 3 * Math.PI * 2 + rand(-0.4, 0.4);
      c.position.set(Math.cos(ang) * 0.128, 0.19 + rand(-0.03, 0.05), Math.sin(ang) * 0.128);
      c.rotation.set(rand(-0.5, 0.5), ang, rand(-0.6, 0.6));
      cracks.add(c);
    }
    g.add(cracks);
    g.userData.crackMat = crackMat;
    g.userData.eggBody = body;
    g.userData.spinBody = body;
    g.userData.h = 0.38;
    return g;
  }

  function lay(world, p) {
    if (!world || !p || !p.ok) return null;
    var D = root.TData;
    var byId = {};
    (D.SPECIES || []).forEach(function (s) { byId[s.id] = s; });
    var sp = byId[p.species];
    if (!sp) return null;
    var pos = p.at || {};
    var x = clamp(pos.x != null ? pos.x : WX * 0.5, 1.2, WX - 1.2);
    var z = clamp(pos.z != null ? pos.z : WZ * 0.55, 1.2, WZ - 1.2);
    var under = !!p.underground;
    var ground = world.terrain.surfaceY ? world.terrain.surfaceY(x, z) : world.terrain.heightAt(x, z);
    var y;
    if (under) {
      /* 땅속 생물의 알 — 굴 속 둥지: 흙을 조금 파 내고 그 안에 */
      y = clamp(ground - 1.15, 0.9, WY - 1.2);
      world.terrain.dig(x, y + 0.25, z, 0.42);
      world.terrain.pendingDig = false;
      world.terrain.rebuild(true);
      y = y + 0.1;
    } else {
      y = ground + 1.1;
    }
    var mesh = eggMesh(sp, p.colors || paletteOf(sp), p.variant);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rand(0, Math.PI * 2);
    world.scene3.add(mesh);
    var egg = {
      id: 'egg' + (++seq), spId: sp.id, sp: sp, colors: p.colors || paletteOf(sp),
      variant: p.variant || null, gen: p.gen || 2, parents: [p.parentA, p.parentB],
      hybrid: !!p.hybrid, x: x, y: y, z: z, mesh: mesh,
      born: world.time || 0, warm: 0, need: p.time || eggTime(sp),
      underground: under, hatched: false, shake: 0, body: null, warmCd: 0
    };
    var PHYS = root.W3Phys;
    if (PHYS) {
      egg.body = PHYS.add(world, {
        kind: 'egg', mesh: mesh, x: x, y: y, z: z, r: 0.02, yOff: 0,
        rest: 0.12, density: 1.5, friction: 0.62, noRoll: false, spin: false,
        data: { egg: egg },
        onImpact: function (b, w2, force) {
          if (force > 1.4 && w2.puff) {
            w2.puff(b.x, b.y + 0.05, b.z, 2, 0xcbbfa6);
            if (w2.spark) w2.spark(b.x, b.y + 0.12, b.z, 2, 0xfff4d0);
          }
        }
      });
    }
    eggs.push(egg);
    return egg;
  }

  function progressOf(world, egg) {
    var t = (world.time || 0) - egg.born + egg.warm;
    return clamp(t / Math.max(1, egg.need), 0, 1);
  }

  /* 알을 따뜻하게 — 손으로 만지면 부화가 빨라집니다 */
  function warm(world, egg, boost) {
    if (!egg || egg.hatched) return 0;
    if (boost == null) {
      if (egg.warmCd > 0) return 0;
      egg.warmCd = 0.55;
      egg.warm += Math.max(3, egg.need * 0.075);
    } else {
      egg.warmCd = 0.55;
      egg.warm += Math.max(0, boost);
    }
    egg.shake = 1;
    if (world && world.spark) world.spark(egg.x, (egg.body ? egg.body.y : egg.y) + 0.22, egg.z, 4, 0xfff0c0);
    if (world && world.hooks && world.hooks.onEggWarm) world.hooks.onEggWarm(egg);
    return progressOf(world, egg);
  }

  function removeEgg(world, egg, quiet) {
    if (!egg) return;
    egg.hatched = true;
    var i = eggs.indexOf(egg);
    if (i >= 0) eggs.splice(i, 1);
    if (egg.body) { root.W3Phys && root.W3Phys.remove(egg.body); egg.body = null; }
    if (egg.mesh && world) world.scene3.remove(egg.mesh);
    if (!quiet && world && world.spark) world.spark(egg.x, egg.y + 0.2, egg.z, 10, 0xfff2c8);
  }

  /* ── 부화 ────────────────────────────────────────────── */
  function hatch(world, egg, opts) {
    if (!egg || egg.hatched) return null;
    opts = opts || {};
    var pos = { x: egg.x, z: egg.z };
    var y = egg.body ? egg.body.y : egg.y;
    removeEgg(world, egg, true);
    var c = SIM.spawn(world, egg.spId, {
      stage: 0, colors: egg.colors, variant: egg.variant, gen: egg.gen,
      lineage: egg.parents, at: { x: pos.x, y: y + 0.15, z: pos.z }, newborn: true
    });
    if (!c) return null;
    c.baby = true;
    c.stage = 0;
    c.growT = 0;
    if (world.spark) world.spark(c.wx, c.wy + 0.3, c.wz, 14, 0xfff0b8);
    if (world.hooks && world.hooks.onHatch) world.hooks.onHatch(c, egg);
    return c;
  }

  /* ── 매 프레임 ─────────────────────────────────────────
   * 알을 흔들고, 시간이 다 되면 깨웁니다.
   * 잘 먹고 기분이 좋은 성체는 스스로 알을 낳습니다(산란). */
  function update(world, dt) {
    if (!world) return;
    var i, egg;
    for (i = eggs.length - 1; i >= 0; i--) {
      egg = eggs[i];
      if (egg.warmCd > 0) egg.warmCd = Math.max(0, egg.warmCd - dt);
      var pr = progressOf(world, egg);
      var mesh = egg.mesh;
      if (!mesh) continue;
      /* 흔들림 — 부화가 가까울수록 크고 잦게 */
      var amp = 0.02 + pr * pr * 0.16;
      var rate = 2.4 + pr * 9;
      var base = egg.body && egg.body.sleeping ? 0.06 : 1;
      mesh.rotation.z = Math.sin((world.time || 0) * rate + egg.x) * amp * base;
      mesh.rotation.x = Math.cos((world.time || 0) * rate * 0.7 + egg.z) * amp * 0.55 * base;
      var cm = mesh.userData.crackMat;
      if (cm) cm.opacity = pr < 0.45 ? 0 : clamp((pr - 0.45) / 0.4, 0, 0.9);
      var eb = mesh.userData.eggBody;
      if (eb) eb.material.emissiveIntensity = 0.45 + Math.sin((world.time || 0) * (3 + pr * 8)) * 0.3 * pr;
      /* 다 되면 부화 */
      if (pr >= 1) hatch(world, egg, {});
    }

    /* 자동 산란 — 배부르고 기분 좋은 성체 */
    var adults = (world.creatures || []).filter(function (c) {
      return c && c.sp && !c.hidden && (c.stage || 0) >= 2 && (c.sp.art.zone || '') !== 'flora';
    });
    if (!adults.length || eggs.length > 7) return;
    for (i = 0; i < adults.length; i++) {
      var c = adults[i];
      c.layCd = c.layCd == null ? rand(40, 120) : c.layCd;
      if (c.layCd > 0) { c.layCd -= dt; continue; }
      if ((c.hunger || 0) > 0.4 || (c.breedCd || 0) > 0) continue;
      c.layCd = rand(210, 330);
      var p = {
        ok: true, species: c.sp.id, colors: paletteOf(c.sp, c.variant), variant: c.variant || null,
        gen: (c.gen || 1) + 1, parentA: c.sp.id, parentB: c.sp.id, hybrid: false,
        time: eggTime(c.sp), underground: (c.sp.art.zone === 'under'),
        at: { x: clamp(c.wx + rand(-0.6, 0.6), 1.3, WX - 1.3), z: clamp(c.wz + rand(-0.6, 0.6), 1.3, WZ - 1.3) }
      };
      var e2 = lay(world, p);
      if (e2) {
        c.breedCd = 120;
        c.hunger = Math.min(1, (c.hunger || 0) + 0.25);
        if (world.spark) world.spark(c.wx, c.wy + 0.4, c.wz, 6, 0xffe0d0);
        if (world.hooks && world.hooks.onLay) world.hooks.onLay(c, e2);
      }
      break;
    }
  }

  function list() { return eggs.slice(); }
  function first() { return eggs[0] || null; }
  function clear(world) {
    eggs.slice().forEach(function (e) { removeEgg(world, e, true); });
    eggs.length = 0;
  }

  /* ── 저장 ────────────────────────────────────────────── */
  function snapshot(world) {
    return eggs.map(function (e) {
      return {
        sp: e.spId, c: e.colors, v: e.variant, g: e.gen, p: e.parents, h: e.hybrid ? 1 : 0,
        x: +e.x.toFixed(2), z: +e.z.toFixed(2),
        e: +Math.max(0, ((world && world.time || 0) - e.born + e.warm)).toFixed(1),
        n: +e.need.toFixed(1), u: e.underground ? 1 : 0
      };
    });
  }
  function restore(world, data) {
    if (!data || !data.length) return;
    data.forEach(function (d) {
      if (!d || !d.sp) return;
      var p = {
        ok: true, species: d.sp, colors: d.c, variant: d.v || null, gen: d.g || 2,
        parentA: (d.p && d.p[0]) || d.sp, parentB: (d.p && d.p[1]) || d.sp, hybrid: !!d.h,
        time: d.n || 70, underground: !!d.u, at: { x: d.x, z: d.z }
      };
      var egg = lay(world, p);
      if (egg) {
        egg.born = (world.time || 0) - (d.e || 0);
        if (egg.body) { egg.body.y = egg.y; }
      }
    });
  }

  root.W3Breed = {
    plan: plan, lay: lay, hatch: hatch, warm: warm, update: update,
    eggs: list, first: first, clear: clear, progressOf: progressOf,
    canBreed: canBreed, findRecipe: findRecipe, recipes: recipes,
    VARIANTS: VARIANTS, VARIANT_KEYS: VARIANT_KEYS, paletteOf: paletteOf, mixHex: mixHex,
    snapshot: snapshot, restore: restore, eggTime: eggTime
  };
}(typeof window !== 'undefined' ? window : this));
