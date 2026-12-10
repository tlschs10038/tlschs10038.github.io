/* 작은 생태계 3D — 생물·식물·입자
 * 스프라이트가 아니라 실제 3D 메시로 짓습니다. 종마다 몸집·색·움직임이 다릅니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ── 공용 지오메트리 (한 번만) ─────────────────────────── */
  var G = {
    sphere: new THREE.SphereGeometry(1, 12, 9),
    sphereLite: new THREE.SphereGeometry(1, 9, 7),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
    cone: new THREE.ConeGeometry(1, 1, 7),
    capsule: new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(1, 1, 4, 9) : new THREE.CylinderGeometry(1, 1, 1, 9),
    disc: new THREE.CircleGeometry(1, 12),
    torus: new THREE.TorusGeometry(1, 0.36, 7, 14)
  };

  var matCache = {};
  function mat(hex, opts) {
    var key = hex + (opts && opts.emissive ? 'e' + opts.emissive + (opts.op ? opts.op : 1) : '');
    if (matCache[key]) return matCache[key];
    var m = new THREE.MeshStandardMaterial({
      color: hex, roughness: opts && opts.rough != null ? opts.rough : 0.82,
      metalness: 0.0, flatShading: !!(opts && opts.flat)
    });
    if (opts && opts.emissive) {
      m.emissive = new THREE.Color(opts.emissive);
      m.emissiveIntensity = opts.op == null ? 1 : opts.op;
    }
    if (opts && opts.transparent) { m.transparent = true; m.opacity = opts.opacity == null ? 0.6 : opts.opacity; }
    matCache[key] = m;
    return m;
  }

  function mesh(geo, material, x, y, z, sx, sy, sz) {
    var m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz);
    m.castShadow = false; m.receiveShadow = false;
    return m;
  }

  function hex2num(h) {
    if (typeof h === 'number') return h;
    return parseInt(String(h).replace('#', ''), 16);
  }
  function shade(hex, k) {
    var c = new THREE.Color(hex2num(hex));
    c.multiplyScalar(k);
    return c.getHex();
  }
  function mixHex(a, b, t) {
    var c = new THREE.Color(hex2num(a)).lerp(new THREE.Color(hex2num(b)), t);
    return c.getHex();
  }

  /* ── 생물 모델 ─────────────────────────────────────────── */
  var FORM_SCALE = {
    mammal: 1.0, bird: 0.95, fish: 0.85, frog: 0.9, salamander: 0.95, snail: 0.85, worm: 1.0,
    ant: 0.55, beetle: 0.6, ladybug: 0.5, waterbeetle: 0.55, longhorn: 0.6,
    butterfly: 0.6, dragonfly: 0.65, firefly: 0.5, cricket: 0.55, cicada: 0.5
  };

  /* 몸·머리·눈 같은 공통 부품 */
  function eyePair(group, primary, r, hx, hy, hz) {
    var white = mat(0xf7f5ee, { rough: 0.4 });
    var black = mat(0x1c1712, { rough: 0.3 });
    [-1, 1].forEach(function (s) {
      var e = mesh(G.sphere, white, hx * s, hy, hz, r, r, r);
      group.add(e);
      var b = mesh(G.sphere, black, hx * s * 1.02, hy, hz * 1.18, r * 0.55, r * 0.62, r * 0.4);
      group.add(b);
    });
  }

  function buildMammal(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    var heavy = flags.heavy ? 1.12 : 1;
    var body = mesh(G.sphereLite, p, 0, 0.30, 0, 0.30 * heavy, 0.26 * heavy, 0.42 * heavy);
    g.add(body);
    var belly = mesh(G.sphereLite, sec, 0, 0.24, 0.04, 0.23, 0.19, 0.32);
    g.add(belly);
    var head = new THREE.Group();
    head.position.set(0, 0.42, 0.33);
    var hd = mesh(G.sphereLite, p, 0, 0, 0, 0.21, 0.20, 0.22);
    head.add(hd);
    var snout = mesh(G.sphereLite, sec, 0, -0.04, 0.17, 0.12, 0.10, 0.13);
    head.add(snout);
    var nose = mesh(G.sphere, acc, 0, -0.02, 0.28, 0.035, 0.03, 0.03);
    head.add(nose);
    eyePair(head, p, 0.045, 0.10, 0.04, 0.14);
    if (flags.ears === 'round' || flags.roundEars) {
      [-1, 1].forEach(function (s) {
        head.add(mesh(G.sphere, p, 0.12 * s, 0.16, -0.02, 0.075, 0.08, 0.04));
        head.add(mesh(G.sphere, sec, 0.12 * s, 0.16, 0.0, 0.045, 0.05, 0.02));
      });
    } else if (flags.ears === 'long' || flags.longEars) {
      [-1, 1].forEach(function (s) {
        head.add(mesh(G.sphere, p, 0.10 * s, 0.26, -0.02, 0.055, 0.18, 0.035));
        head.add(mesh(G.sphere, sec, 0.10 * s, 0.26, 0.005, 0.03, 0.13, 0.02));
      });
    } else if (flags.ears === 'cat' || flags.catEars) {
      [-1, 1].forEach(function (s) {
        var ear = mesh(G.cone, p, 0.11 * s, 0.20, -0.01, 0.08, 0.15, 0.06);
        ear.rotation.z = -0.25 * s;
        head.add(ear);
      });
    } else {
      [-1, 1].forEach(function (s) {
        head.add(mesh(G.sphere, p, 0.13 * s, 0.13, -0.03, 0.06, 0.06, 0.035));
      });
    }
    if (flags.whiskers) {
      var wm = mat(0xded4c0, { rough: 1 });
      [-1, 1].forEach(function (s) {
        for (var i = 0; i < 2; i++) {
          var w = mesh(G.box, wm, 0.09 * s, -0.02 + i * 0.03, 0.27, 0.14, 0.006, 0.006);
          w.rotation.y = s * 0.35; w.rotation.z = s * -0.12;
          head.add(w);
        }
      });
    }
    g.add(head);
    /* 다리 */
    var legs = [];
    [[-0.17, 0.24], [0.17, 0.24], [-0.17, -0.20], [0.17, -0.20]].forEach(function (lp) {
      var pivot = new THREE.Group();
      pivot.position.set(lp[0], 0.20, lp[1]);
      var leg = mesh(G.capsule, shade(c[2], 0.95), 0, -0.10, 0, 0.055, 0.12, 0.055);
      pivot.add(leg);
      var paw = mesh(G.sphere, shade(c[2], 1.05), 0, -0.19, 0.02, 0.05, 0.03, 0.06);
      pivot.add(paw);
      g.add(pivot);
      legs.push(pivot);
    });
    /* 꼬리 */
    var tail = new THREE.Group();
    tail.position.set(0, 0.30, -0.36);
    if (flags.bushy) {
      var t1 = mesh(G.sphere, p, 0, 0.06, -0.12, 0.13, 0.20, 0.13);
      tail.add(t1);
      var t2 = mesh(G.sphere, sec, 0, 0.16, -0.20, 0.10, 0.13, 0.10);
      tail.add(t2);
    } else if (flags.curl) {
      var ct = mesh(G.torus, p, 0, 0.10, -0.08, 0.10, 0.10, 0.10);
      ct.rotation.x = Math.PI / 2;
      tail.add(ct);
    } else {
      var tl = mesh(G.capsule, p, 0, 0.02, -0.16, 0.04, 0.16, 0.04);
      tl.rotation.x = 1.2;
      tail.add(tl);
    }
    g.add(tail);
    if (flags.stripes) {
      for (var i = 0; i < 3; i++) {
        g.add(mesh(G.box, acc, 0, 0.42 - i * 0.001, -0.10 + i * 0.14, 0.30, 0.012, 0.05));
      }
    }
    if (flags.horns) {
      [-1, 1].forEach(function (s) {
        var h = mesh(G.cone, mat(0x8b7a5a), 0.11 * s, 0.52, 0.05, 0.04, 0.18, 0.04);
        h.rotation.z = 0.3 * s;
        g.add(h);
      });
    }
    g.userData.parts = { legs: legs, head: head, tail: tail, body: body };
    return g;
  }

  function buildBird(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    var body = mesh(G.sphereLite, p, 0, 0.30, 0, 0.20, 0.19, 0.30);
    body.rotation.x = 0.12;
    g.add(body);
    g.add(mesh(G.sphereLite, sec, 0, 0.22, 0.06, 0.16, 0.13, 0.22));
    var head = new THREE.Group();
    head.position.set(0, 0.50, 0.16);
    head.add(mesh(G.sphereLite, p, 0, 0, 0, 0.15, 0.15, 0.15));
    var beakCl = flags.duck ? acc : 0xe0a54a;
    var beak = mesh(G.cone, mat(beakCl, { rough: 0.5 }), 0, -0.01, 0.16, flags.duck ? 0.07 : 0.04, flags.duck ? 0.08 : 0.13, flags.duck ? 0.11 : 0.04);
    beak.rotation.x = Math.PI / 2;
    head.add(beak);
    eyePair(head, p, 0.035, 0.09, 0.03, 0.09);
    g.add(head);
    /* 날개 */
    var wings = [];
    [-1, 1].forEach(function (s) {
      var pivot = new THREE.Group();
      pivot.position.set(0.13 * s, 0.36, 0.02);
      var w = mesh(G.sphereLite, sec, 0.16 * s, 0, -0.02, 0.20, 0.045, 0.16);
      pivot.add(w);
      pivot.userData.side = s;
      g.add(pivot);
      wings.push(pivot);
    });
    /* 꼬리 깃 */
    var tail = mesh(G.box, sec, 0, 0.30, -0.32, 0.13, 0.02, 0.20);
    tail.rotation.x = -0.25;
    g.add(tail);
    /* 다리 */
    var legs = [];
    [-1, 1].forEach(function (s) {
      var pivot = new THREE.Group();
      pivot.position.set(0.07 * s, 0.16, 0.0);
      pivot.add(mesh(G.cyl, mat(0xd8a24a), 0, -0.08, 0, 0.014, 0.16, 0.014));
      pivot.add(mesh(G.box, mat(0xd8a24a), 0, -0.16, 0.04, 0.05, 0.012, 0.07));
      g.add(pivot);
      legs.push(pivot);
    });
    g.userData.parts = { wings: wings, head: head, legs: legs, body: body, tail: tail };
    return g;
  }

  function buildFish(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    var long = flags.long ? 1.7 : 1;
    var body = mesh(G.sphereLite, p, 0, 0, 0, 0.13, 0.19, 0.30 * long);
    g.add(body);
    g.add(mesh(G.sphereLite, sec, 0, -0.06, 0.02, 0.10, 0.10, 0.24 * long));
    var tail = new THREE.Group();
    tail.position.set(0, 0, -0.30 * long);
    var fin = mesh(G.cone, acc, 0, 0, -0.10, 0.16, 0.22, 0.02);
    fin.rotation.x = -Math.PI / 2;
    tail.add(fin);
    g.add(tail);
    var dorsal = mesh(G.cone, acc, 0, 0.17, 0, 0.02, 0.14, 0.16);
    dorsal.rotation.z = Math.PI;
    g.add(dorsal);
    [-1, 1].forEach(function (s) {
      var f = mesh(G.sphereLite, sec, 0.12 * s, -0.02, 0.10, 0.02, 0.06, 0.09);
      f.rotation.z = -s * 0.5;
      g.add(f);
    });
    eyePair(g, p, 0.032, 0.075, 0.06, 0.18 * long);
    g.userData.parts = { body: body, tail: tail, dorsal: dorsal };
    return g;
  }

  function buildFrog(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    var body = mesh(G.sphere, p, 0, 0.17, -0.02, 0.24, 0.16, 0.26);
    g.add(body);
    g.add(mesh(G.sphereLite, sec, 0, 0.12, 0.02, 0.19, 0.10, 0.21));
    var head = new THREE.Group();
    head.position.set(0, 0.22, 0.16);
    head.add(mesh(G.sphere, p, 0, 0, 0, 0.18, 0.13, 0.16));
    [-1, 1].forEach(function (s) {
      head.add(mesh(G.sphere, mat(0xf4efe0), 0.10 * s, 0.10, 0.04, 0.068, 0.07, 0.068));
      head.add(mesh(G.sphere, mat(0x191410), 0.10 * s, 0.11, 0.09, 0.035, 0.04, 0.025));
    });
    g.add(head);
    var legs = [];
    [[-0.20, 0.06, 'front'], [0.20, 0.06, 'front'], [-0.17, -0.14, 'back'], [0.17, -0.14, 'back']].forEach(function (lp) {
      var pivot = new THREE.Group();
      pivot.position.set(lp[0], 0.10, lp[1]);
      var leg = mesh(G.capsule, shade(c[0], 0.92), 0, -0.05, 0, lp[2] === 'back' ? 0.075 : 0.05, lp[2] === 'back' ? 0.14 : 0.10, lp[2] === 'back' ? 0.075 : 0.05);
      leg.rotation.z = lp[0] > 0 ? -0.4 : 0.4;
      pivot.add(leg);
      g.add(pivot);
      legs.push(pivot);
    });
    if (flags.stripes) {
      for (var i = 0; i < 3; i++) g.add(mesh(G.box, acc, 0, 0.33, -0.12 + i * 0.11, 0.014, 0.02, 0.05));
    }
    g.userData.parts = { body: body, head: head, legs: legs };
    return g;
  }

  function buildSalamander(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    var segs = [];
    for (var i = 0; i < 4; i++) {
      var s = mesh(G.sphereLite, i === 0 ? p : mixHex(hex2num(c[0]), hex2num(c[2]), i * 0.10), 0, 0.09, 0.16 - i * 0.14, 0.10 - i * 0.008, 0.07, 0.10);
      g.add(s); segs.push(s);
    }
    var head = new THREE.Group();
    head.position.set(0, 0.10, 0.22);
    head.add(mesh(G.sphereLite, p, 0.02, 0, 0, 0.09, 0.06, 0.11));
    eyePair(head, p, 0.026, 0.06, 0.04, 0.05);
    g.add(head);
    var tail = new THREE.Group();
    tail.position.set(0, 0.09, -0.30);
    tail.add(mesh(G.cone, p, 0, 0, -0.13, 0.05, 0.30, 0.06));
    tail.rotation.x = -Math.PI / 2;
    g.add(tail);
    var legs = [];
    [[-0.10, 0.12], [0.10, 0.12], [-0.10, -0.14], [0.10, -0.14]].forEach(function (lp) {
      var pivot = new THREE.Group();
      pivot.position.set(lp[0], 0.07, lp[1]);
      pivot.add(mesh(G.capsule, shade(c[2], 1.1), 0, -0.03, 0, 0.025, 0.06, 0.025));
      g.add(pivot); legs.push(pivot);
    });
    if (flags.spots) {
      for (var s2 = 0; s2 < 4; s2++) g.add(mesh(G.sphereLite, acc, (s2 % 2 ? 0.05 : -0.05), 0.16, 0.06 - s2 * 0.10, 0.022, 0.012, 0.028));
    }
    g.userData.parts = { head: head, tail: tail, legs: legs, segs: segs };
    return g;
  }

  function buildInsect(c, flags, kind) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    if (kind === 'ant') {
      g.add(mesh(G.sphere, p, 0, 0.10, -0.10, 0.075, 0.065, 0.09));
      g.add(mesh(G.sphere, p, 0, 0.11, 0.01, 0.045, 0.04, 0.05));
      var hd = mesh(G.sphere, shade(c[0], 0.9), 0, 0.12, 0.10, 0.055, 0.05, 0.05);
      g.add(hd);
      [-1, 1].forEach(function (s) {
        var an = mesh(G.cyl, acc, 0.03 * s, 0.18, 0.14, 0.006, 0.10, 0.006);
        an.rotation.z = 0.5 * s; an.rotation.x = -0.5;
        g.add(an);
      });
    } else {
      /* 등딱지 곤충 */
      var shellR = kind === 'ladybug' ? 0.115 : 0.10;
      var shell = mesh(G.sphere, p, 0, 0.11, 0, shellR, shellR * 0.72, shellR * 1.25);
      g.add(shell);
      g.add(mesh(G.sphere, shade(c[0], 0.82), 0, 0.07, 0.02, shellR * 0.92, shellR * 0.42, shellR * 1.1));
      var head = mesh(G.sphere, sec, 0, 0.10, shellR * 1.25, 0.045, 0.04, 0.045);
      g.add(head);
      if (kind === 'ladybug' || flags.spots) {
        for (var i = 0; i < 5; i++) {
          var a = i / 5 * TAU;
          g.add(mesh(G.sphereLite, acc, Math.cos(a) * shellR * 0.55, 0.16, Math.sin(a) * shellR * 0.85, 0.022, 0.012, 0.022));
        }
      }
      if (flags.longHorn) {
        [-1, 1].forEach(function (s) {
          var hr = mesh(G.cyl, sec, 0.03 * s, 0.16, shellR * 1.5, 0.006, 0.16, 0.006);
          hr.rotation.x = -0.8; hr.rotation.z = 0.3 * s;
          g.add(hr);
        });
      }
      if (kind === 'firefly') {
        var glow = mesh(G.sphere, mat(0xfff2a8), 0, 0.10, -shellR * 1.1, 0.055, 0.05, 0.06);
        glow.material = new THREE.MeshStandardMaterial({ color: 0xfff6b0, emissive: 0xffe066, emissiveIntensity: 2.2, roughness: 0.4 });
        g.add(glow);
        g.userData.glow = glow;
      }
      var legs = [];
      for (var l = 0; l < 6; l++) {
        var lx = (l % 2 ? 1 : -1) * shellR * 0.95, lz = 0.09 - Math.floor(l / 2) * 0.075;
        var lp = new THREE.Group();
        lp.position.set(lx, 0.06, lz);
        lp.add(mesh(G.cyl, acc, (l % 2 ? 0.035 : -0.035), -0.03, 0, 0.007, 0.075, 0.007));
        g.add(lp); legs.push(lp);
      }
      g.userData.parts = { legs: legs };
      if (flags.elytra) g.userData.elytra = shell;
    }
    g.userData.parts = g.userData.parts || {};
    return g;
  }

  function buildButterfly(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    g.add(mesh(G.capsule, sec, 0, 0, 0, 0.022, 0.10, 0.02));
    var head = mesh(G.sphere, sec, 0, 0.02, 0.10, 0.028, 0.028, 0.028);
    g.add(head);
    var wings = [];
    [-1, 1].forEach(function (s) {
      var pivot = new THREE.Group();
      pivot.position.set(0, 0.0, 0.0);
      var shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.bezierCurveTo(0.10, 0.16, 0.30, 0.14, 0.26, 0.00);
      shape.bezierCurveTo(0.24, -0.10, 0.10, -0.12, 0, 0);
      var geo = new THREE.ShapeGeometry(shape, 8);
      var m1 = new THREE.Mesh(geo, mat(c[0], { rough: 0.9 }));
      m1.rotation.x = -Math.PI / 2;
      m1.rotation.z = Math.PI / 2;
      var m2 = new THREE.Mesh(geo, mat(c[2] || c[1], { rough: 0.9 }));
      m2.rotation.x = -Math.PI / 2;
      m2.rotation.z = Math.PI / 2;
      m1.scale.set(s, s, s); m2.scale.set(s * 0.75, s * 0.75, s * 0.75);
      m1.position.z = 0.02; m2.position.z = -0.06;
      pivot.add(m1); pivot.add(m2);
      pivot.scale.x = s;
      g.add(pivot);
      wings.push(pivot);
    });
    g.scale.setScalar(1);
    g.userData.parts = { wings: wings, head: head };
    return g;
  }

  function buildDragonfly(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    g.add(mesh(G.capsule, p, 0, 0, -0.10, 0.022, 0.20, 0.02));
    var head = mesh(G.sphere, sec, 0, 0.01, 0.12, 0.05, 0.05, 0.05);
    g.add(head);
    [-1, 1].forEach(function (s) {
      g.add(mesh(G.sphere, mat(0x2b2f33), 0.03 * s, 0.02, 0.15, 0.028, 0.028, 0.02));
    });
    var wings = [];
    [-1, 1].forEach(function (s) {
      [0.04, -0.06].forEach(function (zz) {
        var pivot = new THREE.Group();
        pivot.position.set(0, 0.02, zz);
        var w = mesh(G.box, mat(0xdfeef2, { transparent: true, opacity: 0.5, rough: 0.2 }), 0.22 * s, 0, 0, 0.22, 0.004, 0.05);
        pivot.add(w);
        g.add(pivot);
        wings.push(pivot);
      });
    });
    g.userData.parts = { wings: wings, head: head };
    return g;
  }

  function buildSnail(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    var foot = mesh(G.sphereLite, sec, 0, 0.05, 0, 0.11, 0.055, 0.22);
    g.add(foot);
    var shell = mesh(G.torus, p, 0, 0.16, -0.02, 0.12, 0.12, 0.09);
    shell.rotation.x = Math.PI / 2.1;
    g.add(shell);
    g.add(mesh(G.sphere, shade(c[0], 0.9), 0, 0.15, -0.03, 0.07, 0.07, 0.05));
    var head = mesh(G.sphere, sec, 0, 0.07, 0.19, 0.055, 0.05, 0.06);
    g.add(head);
    [-1, 1].forEach(function (s) {
      var st = mesh(G.cyl, sec, 0.03 * s, 0.14, 0.20, 0.007, 0.10, 0.007);
      st.rotation.z = 0.3 * s; st.rotation.x = -0.2;
      g.add(st);
      g.add(mesh(G.sphere, acc, 0.045 * s, 0.19, 0.21, 0.014, 0.014, 0.014));
    });
    g.userData.parts = { head: head };
    return g;
  }

  function buildWorm(c, flags) {
    /* 지렁이 — 마디가 이어진 관. 각 마디는 매 프레임 머리가 지나온 길(굴)을 따라
       늘어났다 줄어들며 기어가도록 sim 쪽에서 배치합니다. */
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.34 });
    var sec = mat(mixHex(hex2num(c[1]), hex2num(c[0]), 0.35), { rough: 0.30 });
    var tip = mat(shade(c[2], 1.05), { rough: 0.5 });
    var N = 16;
    var segs = [];
    var LEN = 1.34;
    for (var i = 0; i < N; i++) {
      var t = i / (N - 1);
      /* 머리는 뭉툭하고 가운데가 두꺼우며 꼬리로 갈수록 가늘게 */
      var body = Math.pow(Math.sin(Math.PI * (0.10 + 0.80 * t)), 0.42);
      var r = 0.088 * (0.52 + 0.52 * body);
      var isBand = (i === 6 || i === 7);            /* 환대(마디 띠) */
      var m = mesh(G.sphereLite, isBand ? sec : (i === N - 1 ? tip : p), 0, 0, -t * LEN, r, r * 0.96, r * 1.5);
      m.userData.rad = r;
      m.userData.t = t;
      g.add(m);
      segs.push(m);
    }
    /* 입가의 작은 주름 — 머리 끝에 살짝 어두운 테 */
    g.add(mesh(G.sphere, tip, 0, 0, 0.035, 0.052, 0.048, 0.03));
    g.userData.parts = { segs: segs };
    g.userData.wormLen = LEN;
    return g;
  }

  /* opts.colors : 유전으로 물려받은 [기본, 보조, 점] 색
     opts.scale  : 아기(0.55) → 어린이(0.78) → 어른(1) 크기 배율
     opts.variant: 희귀 변이(알비노·황금·에메랄드·오닉스) 색 */
  function buildCreatureModel(sp, opts) {
    opts = opts || {};
    var srcCols = (opts.colors && opts.colors.length) ? opts.colors : null;
    if (!srcCols && opts.variant && root.W3Breed && root.W3Breed.paletteOf) {
      srcCols = root.W3Breed.paletteOf(sp, opts.variant);
    }
    var c = (srcCols || sp.art.c || ['#8a8a7a', '#d8d0bc', '#4a4a3a']).map(hex2num);
    var fl = (sp.art.fl || []).join(' ');
    var flags = {
      ears: /longEars/.test(fl) ? 'long' : /catEars/.test(fl) ? 'cat' : (/roundEars/.test(fl) ? 'round' : ''),
      bushy: /bushyTail/.test(fl), curl: /curlTail/.test(fl), heavy: /heavy/.test(fl),
      whiskers: /whiskers/.test(fl), stripes: /stripes/.test(fl), horns: /horns/.test(fl),
      spots: /spots|shellSpots/.test(fl), long: /longBody/.test(fl), duck: /duckBill/.test(fl),
      elytra: /shellSpots/.test(fl), longHorn: /longHorn/.test(fl)
    };
    var form = sp.art.form;
    var g;
    if (form === 'worm') g = buildWorm(c, flags);
    else if (form === 'mammal') g = buildMammal(c, flags);
    else if (form === 'bird') g = buildBird(c, flags);
    else if (form === 'fish') g = buildFish(c, flags);
    else if (form === 'frog') g = buildFrog(c, flags);
    else if (form === 'salamander') g = buildSalamander(c, flags);
    else if (form === 'snail') g = buildSnail(c, flags);
    else if (form === 'butterfly') g = buildButterfly(c, flags);
    else if (form === 'dragonfly') g = buildDragonfly(c, flags);
    else if (form === 'ant') g = buildInsect(c, flags, 'ant');
    else if (form === 'ladybug') g = buildInsect(c, flags, 'ladybug');
    else if (form === 'firefly') g = buildInsect(c, flags, 'firefly');
    else if (form === 'longhorn') g = buildInsect(c, flags, 'beetle');
    else if (form === 'cricket' || form === 'cicada') g = buildInsect(c, flags, 'beetle');
    else if (form === 'waterbeetle') g = buildInsect(c, flags, 'beetle');
    else if (form === 'beetle') g = buildInsect(c, flags, 'beetle');
    else g = buildMammal(c, flags);

    var base = (FORM_SCALE[form] || 1) * (sp.art.s || 1) * (form === 'worm' ? 1.05 : 1.45);
    var grow = opts.scale != null ? opts.scale : 1;
    g.scale.setScalar(base * grow);
    g.userData.baseScale = base;
    /* 발밑 접지 그림자 — 허공에 뜨지 않게 */
    var shCv = document.createElement('canvas');
    shCv.width = shCv.height = 64;
    var sc2 = shCv.getContext('2d');
    var gr = sc2.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(20,26,18,0.55)');
    gr.addColorStop(0.55, 'rgba(20,26,18,0.26)');
    gr.addColorStop(1, 'rgba(20,26,18,0)');
    sc2.fillStyle = gr; sc2.fillRect(0, 0, 64, 64);
    var shTex = new THREE.CanvasTexture(shCv);
    var sh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.9 }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    sh.renderOrder = 1;
    /* 땅속 생물의 그림자는 굴 바닥에 붙여 그립니다(떠 보이지 않게) */
    if (sp.art.zone === 'under') { sh.material.opacity = 0.55; sh.scale.set(0.8, 0.8, 1); sh.visible = false; }
    g.add(sh);
    g.userData.shadow = sh;
    g.userData.form = form;
    return g;
  }

  /* ── 식물 모델 ─────────────────────────────────────────── */
  function buildPlantModelInner(sp, stage) {
    var c = (sp.art.c || ['#5f8a4a', '#8fb06a', '#3f6034']).map(hex2num);
    var form = sp.art.form;
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    var k = [0.18, 0.45, 0.75, 1][clamp(stage, 0, 3)];
    if (stage === 0) {
      g.add(mesh(G.sphereLite, mat(0x4a3a26, { rough: 1 }), 0, 0.03, 0, 0.10, 0.04, 0.10));
      g.add(mesh(G.sphereLite, mat(0xd8c08a), 0, 0.06, 0, 0.03, 0.03, 0.045));
      g.userData.h = 0.12;
      return g;
    }
    if (form === 'moss') {
      var n = stage < 2 ? 3 : 7;
      for (var i = 0; i < n; i++) {
        var a = i / n * TAU;
        var r = 0.06 + (i % 3) * 0.05;
        g.add(mesh(G.sphereLite, i % 2 ? p : sec, Math.cos(a) * r, 0.04 + (i % 2) * 0.02, Math.sin(a) * r, 0.09 * k, 0.06 * k, 0.09 * k));
      }
      g.userData.h = 0.16 * k;
      return g;
    }
    if (form === 'fern') {
      var fronds = stage < 2 ? 3 : (stage === 2 ? 5 : 8);
      for (var f = 0; f < fronds; f++) {
        var fa = f / fronds * TAU;
        var leaf = new THREE.Group();
        leaf.rotation.y = fa;
        var stem = mesh(G.cyl, p, 0, 0.30 * k, 0, 0.012, 0.60 * k, 0.012);
        leaf.add(stem);
        for (var l = 0; l < 5; l++) {
          var ly = 0.12 + l * 0.10;
          var size = (0.17 - l * 0.02) * k;
          [-1, 1].forEach(function (s) {
            var lf = mesh(G.sphereLite, l % 2 ? sec : p, s * size * 0.7, ly * k * 1.6, 0, size, 0.035, size * 0.34);
            lf.rotation.z = s * -0.5;
            leaf.add(lf);
          });
        }
        leaf.rotation.z = 0.25;
        g.add(leaf);
      }
      g.userData.h = 0.7 * k;
      return g;
    }
    if (form === 'reed') {
      var h = 1.5 * k;
      g.add(mesh(G.cyl, p, 0, h / 2, 0, 0.022, h, 0.022));
      for (var r2 = 0; r2 < 4; r2++) {
        var a2 = r2 / 4 * TAU;
        var st2 = mesh(G.cyl, sec, Math.cos(a2) * 0.02, h * 0.5, Math.sin(a2) * 0.02, 0.014, h * 0.9, 0.014);
        st2.rotation.z = Math.cos(a2) * 0.18; st2.rotation.x = Math.sin(a2) * 0.18;
        g.add(st2);
      }
      if (stage >= 2) {
        g.add(mesh(G.sphereLite, acc, 0, h + 0.04, 0, 0.05, 0.12, 0.05));
      }
      if (stage >= 3) {
        for (var s3 = -1; s3 <= 1; s3++) g.add(mesh(G.sphereLite, acc, s3 * 0.06, h + 0.10, 0.02, 0.03, 0.08, 0.03));
      }
      g.userData.h = h + 0.2;
      return g;
    }
    if (form === 'waterplant') {
      var pads = stage < 2 ? 2 : 5;
      for (var w = 0; w < pads; w++) {
        var wa = w / pads * TAU + 0.3;
        var pad = mesh(G.cyl, mat(c[2], { rough: 0.8 }), Math.cos(wa) * 0.10 * k, 0.01, Math.sin(wa) * 0.10 * k, 0.16 * k, 0.01, 0.16 * k);
        pad.rotation.y = wa;
        g.add(pad);
      }
      if (stage >= 2) g.add(mesh(G.sphere, p, 0, 0.08 * k, 0, 0.05 * k, 0.06 * k, 0.05 * k));
      if (stage >= 3) {
        for (var pt = 0; pt < 5; pt++) {
          var pa = pt / 5 * TAU;
          g.add(mesh(G.sphere, mat(0xf2d9e6), Math.cos(pa) * 0.06 * k, 0.13 * k, Math.sin(pa) * 0.06 * k, 0.035, 0.02, 0.035));
        }
      }
      g.userData.h = 0.2 * k;
      return g;
    }
    /* 꽃 · 나무 · 그 밖 */
    var treeish = /shrub|tree/.test((sp.art.fl || []).join(' '));
    var stemH = (treeish ? 0.9 : 0.55) * k;
    g.add(mesh(G.cyl, sec, 0, stemH / 2, 0, 0.018 + 0.01 * k, stemH, 0.018 + 0.01 * k));
    var leaves = stage < 2 ? 2 : 4;
    for (var lv = 0; lv < leaves; lv++) {
      var la = lv / leaves * TAU + 0.4;
      var lf2 = mesh(G.sphereLite, lv % 2 ? p : sec, Math.cos(la) * 0.10 * k, stemH * (0.35 + lv * 0.12), Math.sin(la) * 0.10 * k,
        0.09 * k, 0.034, 0.05 * k);
      lf2.rotation.z = Math.cos(la) * 0.5;
      lf2.rotation.x = Math.sin(la) * 0.5;
      g.add(lf2);
    }
    if (stage >= 3) {
      var bloom = new THREE.Group();
      bloom.position.set(0, stemH + 0.02, 0);
      var petals = form === 'flower' ? 6 : 5;
      for (var pp = 0; pp < petals; pp++) {
        var pAng = pp / petals * TAU;
        var petal = mesh(G.sphereLite, p, Math.cos(pAng) * 0.055 * k, 0.01, Math.sin(pAng) * 0.055 * k, 0.045 * k, 0.028, 0.03 * k);
        petal.rotation.y = -pAng;
        bloom.add(petal);
      }
      bloom.add(mesh(G.sphereLite, mat(form === 'flower' && /dandelion/.test((sp.art.fl || []).join(' ')) ? 0xf6efc8 : acc), 0, 0.012, 0, 0.028 * k, 0.02, 0.028 * k));
      g.add(bloom);
      g.userData.bloom = bloom;
    }
    g.userData.h = stemH + 0.12;
    return g;
  }

  /* 뿌리 — 흙속으로 내려간 가는 줄기 (투시·단면에서 보입니다) */
  function addRoots(g, sp, stage) {
    if (!stage) return;
    var h = g.userData.h || 0.3;
    var k = clamp(h / 0.7, 0.4, 1.5);
    var rnd = mulberry32(hex2num((sp.art.c && sp.art.c[2]) || '#5f8a4a') + stage * 7);
    var parts = [], total = 0;
    var n = stage >= 3 ? 4 : 3;
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU + rnd() * 0.9;
      var len = (0.24 + rnd() * 0.26) * k * 1.5;
      var geo = new THREE.CylinderGeometry(0.0028, 0.012, len, 4, 1, true).toNonIndexed();
      geo.translate(0, -len / 2, 0);
      geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(Math.sin(ang) * 0.85, 0, Math.cos(ang) * 0.85)));
      geo.translate(Math.cos(ang) * 0.03, 0.02, Math.sin(ang) * 0.03);
      parts.push(geo);
      total += geo.attributes.position.count;
    }
    var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
    var off = 0;
    parts.forEach(function (p2) {
      pos.set(p2.attributes.position.array, off * 3);
      nor.set(p2.attributes.normal.array, off * 3);
      off += p2.attributes.position.count;
      p2.dispose();
    });
    var rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    var roots = new THREE.Mesh(rg, mat(0xa08c69, { rough: 1 }));
    roots.userData.roots = true;
    roots.frustumCulled = false;
    g.add(roots);
  }

  function buildPlantModel(sp, stage) {
    var g = buildPlantModelInner(sp, stage);
    addRoots(g, sp, stage || 0);
    return g;
  }

  /* ── 입자 (먼지 · 물방울 · 꽃가루) ─────────────────────── */
  var _dotTex = null;
  function dotTexture() {
    if (_dotTex) return _dotTex;
    var cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    var c = cv.getContext('2d');
    var g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
    _dotTex = new THREE.CanvasTexture(cv);
    return _dotTex;
  }
  function ParticleField(max, color, size, opts) {
    opts = opts || {};
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(max * 3);
    var col = new Float32Array(max * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mtl = new THREE.PointsMaterial({
      size: size, vertexColors: true, transparent: true, opacity: opts.opacity == null ? 0.95 : opts.opacity,
      depthWrite: false, sizeAttenuation: true, map: dotTexture(), alphaTest: 0.02
    });
    var pts = new THREE.Points(geo, mtl);
    pts.frustumCulled = false;
    this.max = max; this.geo = geo; this.mesh = pts; this.n = 0;
    this.p = [];
    this.color = new THREE.Color(color);
    for (var i = 0; i < max; i++) this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, age: 0, r: 0, g: 0, b: 0, grav: -9.8, size: 1 });
    this.dirty = true;
  }
  ParticleField.prototype.spawn = function (x, y, z, vx, vy, vz, life, col, grav) {
    var q = null;
    for (var i = 0; i < this.max; i++) {
      var p = this.p[i];
      if (p.age >= p.life) { q = p; break; }
    }
    if (!q) { q = this.p[Math.floor(Math.random() * this.max)]; }
    q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz;
    q.life = life; q.age = 0; q.grav = grav == null ? -9.8 : grav;
    var c = col ? new THREE.Color(col) : this.color;
    q.r = c.r; q.g = c.g; q.b = c.b;
  };
  ParticleField.prototype.update = function (dt) {
    var arr = this.geo.attributes.position.array;
    var carr = this.geo.attributes.color.array;
    var n = 0;
    for (var i = 0; i < this.max; i++) {
      var p = this.p[i];
      if (p.age >= p.life) continue;
      p.age += dt;
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.age >= p.life) continue;
      var k = 1 - p.age / p.life;
      arr[n * 3] = p.x; arr[n * 3 + 1] = p.y; arr[n * 3 + 2] = p.z;
      carr[n * 3] = p.r * (0.5 + k * 0.5); carr[n * 3 + 1] = p.g * (0.5 + k * 0.5); carr[n * 3 + 2] = p.b * (0.5 + k * 0.5);
      n++;
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.n = n;
  };

  root.W3Life = {
    buildCreatureModel: buildCreatureModel,
    buildPlantModel: buildPlantModel,
    ParticleField: ParticleField,
    mat: mat, G: G, mesh: mesh, hex2num: hex2num, shade: shade, mixHex: mixHex, rand: rand, clamp: clamp
  };
}(typeof window !== 'undefined' ? window : this));
