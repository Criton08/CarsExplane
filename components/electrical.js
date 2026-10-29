import * as THREE from "three";
import { mat, mesh, bar, alongX, alongZ, palette } from "./common.js";

/* =========================================================
   IMPIANTO ELETTRICO
   Batteria (HV o 12V), centraline con PCB, scatola fusibili,
   cablaggio a fasci, alternatore/inverter, motorino, sensori,
   bobine. Animazione: impulsi sui cavi, LED, ventole, SOC.
   ========================================================= */

/* ===== UTILITY LOCALI ===== */

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const UNIT_HEX = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const UNIT_SPHERE = new THREE.SphereGeometry(1, 8, 6);
const UNIT_RING = new THREE.TorusGeometry(1, 0.07, 5, 12);

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _z = new THREE.Vector3(0, 0, 1);

function instanced(geo, material, items) {
    const im = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
    im.count = items.length;

    items.forEach((it, i) => {
        _p.set(it.x || 0, it.y || 0, it.z || 0);

        if (it.q) {
            _q.copy(it.q);
        } else {
            _e.set(it.rx || 0, it.ry || 0, it.rz || 0);
            _q.setFromEuler(_e);
        }

        _s.set(it.sx === undefined ? 1 : it.sx, it.sy === undefined ? 1 : it.sy, it.sz === undefined ? 1 : it.sz);
        _m4.compose(_p, _q, _s);
        im.setMatrixAt(i, _m4);

        if (it.color !== undefined) {
            im.setColorAt(i, _c.set(it.color));
        }
    });

    im.instanceMatrix.needsUpdate = true;

    if (im.instanceColor) {
        im.instanceColor.needsUpdate = true;
    }

    return im;
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
    return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

function cyl(rt, rb, h, seg, material, x = 0, y = 0, z = 0) {
    return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material, x, y, z);
}

function rng(seed) {
    let a = seed >>> 0;

    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function labelTexture(text, fg, bg, w = 128, h = 64, size = 40) {
    if (typeof document === "undefined") {
        return null;
    }

    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;

    const ctx = cv.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = fg;
    ctx.font = "bold " + size + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + 2);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    return tex;
}

function labelPlane(text, w, h, fg, bg, size, x, y, z) {
    const tex = labelTexture(text, fg, bg, 128, Math.round(128 * h / w), size);
    const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.1 })
    );
    m.position.set(x, y, z);
    return m;
}

/* Connettore multipolare: faccia verso +z, origine sul retro */

function connector(cols, rows, bodyMat, pinMat) {
    const w = cols * 0.055 + 0.08;
    const h = rows * 0.055 + 0.07;
    const grp = new THREE.Group();

    grp.add(box(w, h, 0.14, bodyMat, 0, 0, 0.07));
    grp.add(box(w * 0.5, 0.025, 0.1, bodyMat, 0, h / 2 + 0.012, 0.05));

    const pins = [];

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            pins.push({
                x: (i - (cols - 1) / 2) * 0.055,
                y: (j - (rows - 1) / 2) * 0.055,
                z: 0.145,
                sx: 0.022,
                sy: 0.022,
                sz: 0.06
            });
        }
    }

    grp.add(instanced(UNIT_BOX, pinMat, pins));
    grp.userData.size = [w, h];

    return grp;
}

/* Ventola con asse Y: ruota il gruppo restituito attorno a Y */

function makeFan(r, blades, bladeMat, hubMat) {
    const spin = new THREE.Group();

    spin.add(cyl(r * 0.22, r * 0.22, 0.05, 14, hubMat, 0, 0, 0));

    for (let i = 0; i < blades; i++) {
        const piv = new THREE.Group();
        piv.rotation.y = (i / blades) * Math.PI * 2;

        const b = box(r * 0.72, 0.012, r * 0.32, bladeMat, r * 0.58, 0, 0);
        b.rotation.x = 0.45;
        piv.add(b);
        spin.add(piv);
    }

    return spin;
}

/* PCB con componenti istanziati (superficie superiore a y = 0) */

function makePcb(w, d, seed, M) {
    const rnd = rng(seed);
    const grp = new THREE.Group();

    grp.add(box(w, 0.03, d, M.pcb, 0, -0.015, 0));

    const traces = [];
    const nt = Math.round(w * d * 90);

    for (let i = 0; i < nt; i++) {
        const horiz = rnd() < 0.5;
        const len = 0.08 + rnd() * 0.3;

        traces.push({
            x: (rnd() - 0.5) * (w - 0.1),
            y: 0.002,
            z: (rnd() - 0.5) * (d - 0.1),
            sx: horiz ? len : 0.008,
            sy: 0.003,
            sz: horiz ? 0.008 : len
        });
    }

    grp.add(instanced(UNIT_BOX, M.trace, traces));

    const chips = [];
    const pins = [];
    const res = [];
    const caps = [];
    const cer = [];
    const cell = 0.16;
    const nx = Math.floor((w - 0.1) / cell);
    const nz = Math.floor((d - 0.22) / cell);

    for (let ix = 0; ix < nx; ix++) {
        for (let iz = 0; iz < nz; iz++) {

            const x = (ix - (nx - 1) / 2) * cell;
            const z = (iz - (nz - 1) / 2) * cell + 0.03;
            const r = rnd();

            if (r < 0.2) {
                const sx = 0.1 + rnd() * 0.04;
                chips.push({ x, y: 0.02, z, sx, sy: 0.035, sz: 0.09 });

                for (let k = 0; k < 4; k++) {
                    for (let side = -1; side <= 1; side += 2) {
                        pins.push({
                            x: x + (k - 1.5) * (sx / 4.2),
                            y: 0.008,
                            z: z + side * 0.055,
                            sx: 0.012,
                            sy: 0.008,
                            sz: 0.03
                        });
                    }
                }
            } else if (r < 0.42) {
                res.push({
                    x, y: 0.015, z, sx: 0.09, sy: 0.028, sz: 0.036,
                    ry: rnd() < 0.5 ? 0 : Math.PI / 2,
                    color: rnd() < 0.5 ? 0xc8a96a : 0x4a78b0
                });
            } else if (r < 0.54) {
                caps.push({ x, y: 0.045, z, sx: 0.07, sy: 0.09, sz: 0.07, color: rnd() < 0.5 ? 0x1f3f8a : 0x9aa0a8 });
            } else if (r < 0.66) {
                cer.push({ x, y: 0.015, z, sx: 0.05, sy: 0.03, sz: 0.03, ry: rnd() < 0.5 ? 0 : Math.PI / 2, color: 0xb88a4a });
            }
        }
    }

    grp.add(instanced(UNIT_BOX, M.chip, chips));
    grp.add(instanced(UNIT_BOX, M.steel, pins));
    grp.add(instanced(UNIT_BOX, M.comp, res));
    grp.add(instanced(UNIT_CYL, M.comp, caps));
    grp.add(instanced(UNIT_BOX, M.comp, cer));

    /* Striscia di pin dorati sul bordo */

    const hdr = [];

    for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 2; j++) {
            hdr.push({ x: (i - 5.5) * 0.045, y: 0.05, z: -d / 2 + 0.05 + j * 0.045, sx: 0.016, sy: 0.07, sz: 0.016 });
        }
    }

    grp.add(box(0.56, 0.04, 0.12, M.black, 0, 0.02, -d / 2 + 0.073));
    grp.add(instanced(UNIT_BOX, M.gold, hdr));

    return grp;
}

/* ===== COSTRUTTORE PRINCIPALE ===== */

export function buildElectrical(p) {

    const c = palette(p);
    const g = new THREE.Group();

    const hv = !!p.hybrid;
    const cyls = Math.max(2, Math.min(12, p.cyl || 6));

    /* Materiali */

    const M = {
        alu: c.alu,
        steel: c.steel,
        accent: c.accent,
        black: mat(0x17181b, 0.05, 0.62),
        plastic: mat(0x26282d, 0.05, 0.55),
        dark: c.dark,
        rubber: c.rubber,
        copper: mat(0xb87333, 0.9, 0.28),
        gold: mat(0xd4af37, 0.9, 0.3),
        brass: mat(0xb5a642, 0.8, 0.35),
        pcb: mat(0x0f3d26, 0.2, 0.55),
        trace: mat(0xb8934a, 0.8, 0.35),
        chip: mat(0x0c0d10, 0.2, 0.5),
        comp: mat(0xffffff, 0.3, 0.55),
        orange: mat(0xff6a00, 0.15, 0.5),
        orangeDark: mat(0xd95a00, 0.15, 0.5),
        teal: mat(0x2fa4c4, 0.0, 0.5),
        red: mat(0xc2171d, 0.1, 0.55)
    };

    const wireMats = new Map();

    function wireMat(color) {
        if (!wireMats.has(color)) {
            wireMats.set(color, mat(color, 0.1, 0.55));
        }
        return wireMats.get(color);
    }

    /* Registri per l'animazione */

    const leds = [];
    const fans = [];
    const paths = [];
    const ties = [];

    function addLed(color, x, y, z, freq, phase, duty, parent) {
        const m = new THREE.MeshStandardMaterial({
            color: 0x101010, emissive: color, emissiveIntensity: 0.2, roughness: 0.4
        });
        parent.add(box(0.05, 0.025, 0.05, m, x, y, z));
        leds.push({ m, freq, phase, duty });
    }

    function addFan(spin, axis, speed) {
        fans.push({ spin, speed });
        return spin;
    }

    /* Fascio di cavi paralleli con fascette e impulsi */

    function addBundle(pts, colors, r, spread, pulse) {

        const base = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
        const len = base.getLength();
        const N = Math.max(20, Math.round(len * 12));
        const frames = base.computeFrenetFrames(N, false);
        const n = colors.length;
        const rad = n > 1 ? spread : 0;

        colors.forEach((col, i) => {
            const ang = (i / n) * Math.PI * 2;
            const ps = [];

            for (let k = 0; k <= N; k++) {
                const pt = base.getPoint(k / N);
                pt.addScaledVector(frames.normals[k], Math.cos(ang) * rad);
                pt.addScaledVector(frames.binormals[k], Math.sin(ang) * rad);
                ps.push(pt);
            }

            const cv = new THREE.CatmullRomCurve3(ps);
            g.add(new THREE.Mesh(new THREE.TubeGeometry(cv, N, r, 6, false), wireMat(col)));
        });

        /* Fascette */

        const nTies = Math.floor(len / 0.7);

        for (let i = 0; i < nTies; i++) {
            const f = (i + 0.5) / nTies;
            const pt = base.getPoint(f);
            const tg = base.getTangent(f);
            const s = rad + r * 1.35;

            ties.push({
                x: pt.x, y: pt.y, z: pt.z,
                sx: s, sy: s, sz: s,
                q: new THREE.Quaternion().setFromUnitVectors(_z, tg)
            });
        }

        if (pulse) {
            paths.push({
                pts: base.getPoints(60),
                n: pulse.n || 3,
                speed: pulse.speed || 0.25,
                phase: pulse.phase || 0,
                color: pulse.color,
                size: Math.max(0.035, (rad + r) * 1.15)
            });
        }

        return base;
    }

    /* Cavo singolo */

    function addWire(pts, r, color, pulse) {
        return addBundle(pts, [color], r, 0, pulse);
    }

    /* ===== BATTERIA ===== */

    const cols = hv ? 8 : 5;
    const rows = hv ? 3 : 2;
    const D = rows * 1.0 + 0.3;
    const W = hv ? cols * 0.55 + 0.9 : 2.5;
    const baseZ = (hv ? D / 2 : 0.65) + (hv ? 0.95 : 1.95);

    const LV = 0xffe27a;
    const HVC = 0xff9a3c;
    const SIG = 0x7affc8;
    const SENSE = 0x9ad0ff;

    let socSegs = null;
    let socGlow = null;
    let eye = null;

    /* Piastra base comune */

    g.add(box(W + 0.3, 0.06, (hv ? D : 1.5) + 0.3, M.dark, 0, -0.5, 0));

    if (hv) {

        /* Involucro con nervature e viti */

        g.add(box(W, 0.1, D, M.plastic, 0, -0.45, 0));
        g.add(box(W, 0.45, 0.06, M.plastic, 0, -0.175, D / 2 - 0.03));
        g.add(box(W, 0.45, 0.06, M.plastic, 0, -0.175, -D / 2 + 0.03));
        g.add(box(0.06, 0.45, D, M.plastic, -W / 2 + 0.03, -0.175, 0));
        g.add(box(0.06, 0.45, D, M.plastic, W / 2 - 0.03, -0.175, 0));

        const ribs = [];
        const screws = [];

        for (let i = 0; i < 12; i++) {
            const x = -W / 2 + 0.3 + i * ((W - 0.6) / 11);
            ribs.push({ x, y: -0.2, z: D / 2 + 0.03, sx: 0.07, sy: 0.4, sz: 0.06 });
            ribs.push({ x, y: -0.2, z: -D / 2 - 0.03, sx: 0.07, sy: 0.4, sz: 0.06 });
            screws.push({ x, y: 0.06, z: D / 2 - 0.03, sx: 0.06, sy: 0.04, sz: 0.06 });
            screws.push({ x, y: 0.06, z: -D / 2 + 0.03, sx: 0.06, sy: 0.04, sz: 0.06 });
        }

        for (let i = 0; i < 6; i++) {
            const z = -D / 2 + 0.3 + i * ((D - 0.6) / 5);
            ribs.push({ x: W / 2 + 0.03, y: -0.2, z, sx: 0.06, sy: 0.4, sz: 0.07 });
            ribs.push({ x: -W / 2 - 0.03, y: -0.2, z, sx: 0.06, sy: 0.4, sz: 0.07 });
            screws.push({ x: W / 2 - 0.03, y: 0.06, z, sx: 0.06, sy: 0.04, sz: 0.06 });
            screws.push({ x: -W / 2 + 0.03, y: 0.06, z, sx: 0.06, sy: 0.04, sz: 0.06 });
        }

        g.add(instanced(UNIT_BOX, M.plastic, ribs));
        g.add(instanced(UNIT_HEX, M.steel, screws));

        /* Piedini di fissaggio */

        [-1, 1].forEach((sx) => {
            g.add(box(0.4, 0.06, 0.5, M.alu, sx * (W / 2 + 0.15), -0.46, D / 2 - 0.4));
            g.add(box(0.4, 0.06, 0.5, M.alu, sx * (W / 2 + 0.15), -0.46, -D / 2 + 0.4));
        });

        /* Piastra di raffreddamento + tubi */

        g.add(box(cols * 0.55 + 0.1, 0.03, rows + 0.1, M.alu, 0, -0.36, 0));

        const cool = new THREE.CatmullRomCurve3([
            [-2.48, 0.55, -0.5], [-2.48, 0.2, -0.5], [-2.25, 0.12, -0.5], [2.0, 0.12, -0.5], [2.4, 0.12, -0.5],
            [2.55, 0.12, 0], [2.4, 0.12, 0.5], [2.0, 0.12, 0.5], [-2.25, 0.12, 0.5], [-2.48, 0.2, 0.5], [-2.48, 0.55, 0.5]
        ].map((q) => new THREE.Vector3(...q)));

        g.add(new THREE.Mesh(new THREE.TubeGeometry(cool, 160, 0.07, 8, false), M.teal));

        [-0.5, 0.5].forEach((z) => {
            g.add(cyl(0.1, 0.1, 0.1, 12, M.steel, -2.48, 0.58, z));
            g.add(cyl(0.12, 0.12, 0.05, 12, M.black, -2.48, 0.66, z));
            g.add(cyl(0.095, 0.095, 0.03, 12, M.steel, -2.48, 0.42, z));
        });

        /* Celle, terminali, bus-bar */

        const cellItems = [];
        const capItems = [];
        const posT = [];
        const negT = [];
        const bolts = [];
        const bars = [];
        const rc = rng(7);

        for (let j = 0; j < rows; j++) {
            for (let i = 0; i < cols; i++) {

                const x = (i - (cols - 1) / 2) * 0.55;
                const z = (j - (rows - 1) / 2) * 1.0;

                cellItems.push({
                    x, y: -0.02, z, sx: 0.46, sy: 0.64, sz: 0.74,
                    color: _c.setHSL(0.6, 0.35, 0.2 + rc() * 0.05).getHex()
                });
                capItems.push({ x, y: 0.31, z, sx: 0.44, sy: 0.03, sz: 0.72, color: 0x9ca3ad });
                posT.push({ x: x - 0.12, y: 0.35, z, sx: 0.07, sy: 0.05, sz: 0.07 });
                negT.push({ x: x + 0.12, y: 0.35, z, sx: 0.07, sy: 0.05, sz: 0.07 });
                bolts.push({ x: x - 0.12, y: 0.395, z, sx: 0.055, sy: 0.03, sz: 0.055 });
                bolts.push({ x: x + 0.12, y: 0.395, z, sx: 0.055, sy: 0.03, sz: 0.055 });

                if (i < cols - 1) {
                    bars.push({ x: x + 0.275, y: 0.385, z, sx: 0.31, sy: 0.025, sz: 0.1 });
                }
            }
        }

        /* Collegamenti tra le file e uscite */

        const xe = ((cols - 1) / 2) * 0.55 + 0.12;
        bars.push({ x: xe, y: 0.385, z: -0.5, sx: 0.1, sy: 0.025, sz: 1.0 });
        bars.push({ x: -xe, y: 0.385, z: 0.5, sx: 0.1, sy: 0.025, sz: 1.0 });
        bars.push({ x: xe, y: 0.385, z: 1.275, sx: 0.1, sy: 0.025, sz: 0.55 });
        bars.push({ x: -xe - 0.12, y: 0.385, z: -1.0, sx: 0.14, sy: 0.025, sz: 0.1 });
        bars.push({ x: -xe - 0.25, y: 0.2, z: 0.28, sx: 0.12, sy: 0.04, sz: 2.55 });

        g.add(instanced(UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.55 }), cellItems));
        g.add(instanced(UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.35 }), capItems));
        g.add(instanced(UNIT_CYL, M.accent, posT));
        g.add(instanced(UNIT_CYL, M.steel, negT));
        g.add(instanced(UNIT_HEX, M.steel, bolts));
        g.add(instanced(UNIT_BOX, M.copper, bars));

        /* Moduli numerati */

        for (let i = 0; i < cols; i++) {
            const x = (i - (cols - 1) / 2) * 0.55;
            const lab = labelPlane(String(i + 1).padStart(2, "0"), 0.3, 0.15, "#e8edf2", "#1b2430", 40, x, 0.33, 1.2);
            lab.rotation.x = -Math.PI / 2;
            g.add(lab);
        }

        /* Cavi di sensing + tronco verso BMS */

        const tapColors = [0xd0021b, 0xff8c00, 0xe6c200, 0x2fa64a, 0x1f7bd6, 0x8e44ad, 0xf2f2f2, 0x7a4a2a];
        const trunk = [];

        for (let i = 0; i < cols; i++) {
            const x = (i - (cols - 1) / 2) * 0.55;
            g.add(new THREE.Mesh(
                new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
                    new THREE.Vector3(x - 0.12, 0.4, -1.0),
                    new THREE.Vector3(x - 0.12, 0.46, -1.35),
                    new THREE.Vector3(x - 0.12, 0.42, -1.75)
                ]), 10, 0.012, 5, false),
                wireMat(tapColors[i])
            ));
        }

        trunk.push([-2.0, 0.42, -1.75], [-0.6, 0.42, -1.75], [0.6, 0.42, -1.75], [1.0, 0.2, -1.8], [1.0, 0.1, -1.9]);
        addBundle(trunk, tapColors.slice(0, 5), 0.014, 0.03, { n: 3, speed: 0.22, color: SENSE });

        /* Display carica + striscia luminosa */

        g.add(box(0.9, 0.16, 0.03, M.black, 0, -0.17, D / 2 + 0.06));
        socSegs = [];

        for (let i = 0; i < 5; i++) {
            const m = new THREE.MeshStandardMaterial({
                color: 0x101010,
                emissive: i < 2 ? 0xffb020 : 0x30e070,
                emissiveIntensity: 0.1
            });
            g.add(box(0.12, 0.08, 0.012, m, (i - 2) * 0.16, -0.17, D / 2 + 0.082));
            socSegs.push(m);
        }

        socGlow = new THREE.MeshStandardMaterial({
            color: 0x101010,
            emissive: new THREE.Color(p.accent),
            emissiveIntensity: 0.5
        });
        g.add(box(W - 0.4, 0.025, 0.03, socGlow, 0, 0.0, D / 2 + 0.02));

        /* Connettori HV sulla parete anteriore */

        [-1, 1].forEach((sx) => {
            const con = connector(2, 1, M.orange, M.copper);
            con.scale.setScalar(1.6);
            con.position.set(sx * 2.1, -0.12, D / 2);
            g.add(con);
        });

    } else {

        /* Batteria 12V */

        g.add(box(2.5, 0.8, 1.3, mat(0x1b1d22, 0.1, 0.6), 0, 0, 0));
        g.add(box(2.4, 0.06, 1.2, mat(0x2a2d33, 0.1, 0.6), 0, 0.43, 0));
        g.add(box(2.6, 0.06, 1.4, M.steel, 0, -0.38, 0));
        g.add(labelPlane("12V 70Ah", 1.3, 0.5, "#f2f2f2", "#12151a", 22, 0, 0.02, 0.652));
        g.add(box(2.4, 0.08, 0.02, M.accent, 0, 0.34, 0.652));

        const capsB = [];

        for (let i = 0; i < 6; i++) {
            capsB.push({ x: -0.95 + i * 0.38, y: 0.47, z: -0.1, sx: 0.2, sy: 0.04, sz: 0.2 });
        }

        g.add(instanced(UNIT_CYL, M.black, capsB));

        [-1, 1].forEach((sx) => {
            const cap = cyl(0.1, 0.13, 0.14, 16, M.steel, sx * 1.0, 0.54, 0.42);
            g.add(cap);
            g.add(cyl(0.16, 0.16, 0.05, 16, sx > 0 ? M.red : M.black, sx * 1.0, 0.62, 0.42));
        });

        /* Maniglia e indicatore di carica */

        g.add(box(1.0, 0.04, 0.06, M.black, 0, 0.5, -0.5));
        g.add(box(0.06, 0.1, 0.06, M.black, -0.5, 0.48, -0.5));
        g.add(box(0.06, 0.1, 0.06, M.black, 0.5, 0.48, -0.5));

        eye = new THREE.MeshStandardMaterial({ color: 0x103018, emissive: 0x30e070, emissiveIntensity: 0.5 });
        g.add(cyl(0.07, 0.07, 0.02, 16, eye, 0.0, 0.47, 0.25));
    }

    /* ===== CENTRALINE ===== */

    function makeEcu(x, z, kind, seed, d) {

        const w = 0.9;
        const grp = new THREE.Group();
        grp.position.set(x, 0, z);

        grp.add(box(w, 0.14, d, kind === "open" ? M.accent : M.alu, 0, 0.03, 0));

        if (kind === "open") {
            const wallM = M.plastic;
            grp.add(box(w, 0.12, 0.03, wallM, 0, 0.16, d / 2 - 0.015));
            grp.add(box(w, 0.12, 0.03, wallM, 0, 0.16, -d / 2 + 0.015));
            grp.add(box(0.03, 0.12, d, wallM, w / 2 - 0.015, 0.16, 0));
            grp.add(box(0.03, 0.12, d, wallM, -w / 2 + 0.015, 0.16, 0));

            const pcb = makePcb(w - 0.1, d - 0.1, seed, M);
            pcb.position.y = 0.1;
            grp.add(pcb);

            addLed(0x30e070, w / 2 - 0.1, 0.22, d / 2 - 0.1, 0.5, 0, 0.5, grp);
        } else {
            grp.add(box(w * 0.96, 0.16, d * 0.96, M.dark, 0, 0.18, 0));

            const fins = [];

            for (let i = 0; i < 9; i++) {
                fins.push({ x: (i - 4) * (w * 0.88 / 8), y: 0.33, z: 0, sx: 0.03, sy: 0.14, sz: d * 0.78 });
            }

            grp.add(instanced(UNIT_BOX, M.alu, fins));
            grp.add(box(0.3, 0.02, 0.1, M.accent, 0, 0.27, d / 2 - 0.05));
            addLed(kind === "finsA" ? 0x2f9bff : 0xff5030, w / 2 - 0.08, 0.28, d / 2 - 0.08, kind === "finsA" ? 1.3 : 0.8, seed * 0.37, 0.3, grp);
        }

        /* Connettori su entrambe i lati */

        const c1 = connector(6, 2, M.black, M.gold);
        c1.rotation.y = Math.PI;
        c1.position.set(-0.2, 0.1, -d / 2);
        grp.add(c1);

        const c2 = connector(4, 2, M.black, M.gold);
        c2.rotation.y = Math.PI;
        c2.position.set(0.2, 0.1, -d / 2);
        grp.add(c2);

        const c3 = connector(8, 2, M.black, M.gold);
        c3.position.set(0.15, 0.1, d / 2);
        grp.add(c3);

        g.add(grp);
        return grp;
    }

    const ecuD = 0.7;
    const ecuX = [-1.1, 0, 1.1];
    const kinds = ["finsA", "open", "finsB"];

    ecuX.forEach((x, i) => makeEcu(x, baseZ, kinds[i], 11 + i * 5, ecuD));

    if (hv) {
        const bms = makeEcu(1.2, -2.35, "finsA", 3, ecuD);
        bms.scale.setScalar(1);
    }

    /* ===== SCATOLA FUSIBILI E RELE ===== */

    const fx = 2.75;

    g.add(box(1.3, 0.14, 0.9, M.plastic, fx, 0.03, baseZ));

    const slots = [];
    const fuses = [];
    const fuseCols = [0xc09a6b, 0xd22b2b, 0x3a7bd5, 0xe6c200, 0x2fa64a, 0xd22b2b, 0xe6c200, 0x3a7bd5];

    for (let r = 0; r < 2; r++) {
        for (let i = 0; i < 8; i++) {
            const x = fx - 0.52 + i * 0.148;
            const z = baseZ + 0.2 + r * 0.14;
            slots.push({ x, y: 0.12, z, sx: 0.1, sy: 0.04, sz: 0.04 });
            fuses.push({ x, y: 0.17, z, sx: 0.085, sy: 0.08, sz: 0.03, color: fuseCols[(i + r * 3) % fuseCols.length] });
        }
    }

    g.add(instanced(UNIT_BOX, M.dark, slots));
    g.add(instanced(UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true, opacity: 0.9 }), fuses));

    const relays = [];
    const relayPins = [];

    for (let i = 0; i < 4; i++) {
        const x = fx - 0.45 + i * 0.3;
        const z = baseZ - 0.18;
        relays.push({ x, y: 0.2, z, sx: 0.22, sy: 0.22, sz: 0.2, color: i === 1 ? 0x2a4a8a : 0x1a1c20 });

        for (let k = 0; k < 4; k++) {
            relayPins.push({ x: x + (k - 1.5) * 0.05, y: 0.1, z: z + 0.12, sx: 0.015, sy: 0.04, sz: 0.04 });
        }
    }

    g.add(instanced(UNIT_BOX, mat(0xffffff, 0.1, 0.6), relays));
    g.add(instanced(UNIT_BOX, M.gold, relayPins));
    g.add(cyl(0.05, 0.05, 0.16, 10, M.steel, fx - 0.55, 0.18, baseZ - 0.38));
    g.add(cyl(0.05, 0.05, 0.16, 10, M.steel, fx - 0.4, 0.18, baseZ - 0.38));
    g.add(box(0.5, 0.025, 0.12, M.accent, fx + 0.35, 0.12, baseZ - 0.38));

    /* ===== ALTERNATORE / INVERTER ===== */

    function makeInverter(x, z, ledColor) {
        const grp = new THREE.Group();
        grp.position.set(x, 0, z);

        grp.add(box(1.1, 0.55, 1.0, M.alu, 0, -0.17, 0));
        grp.add(box(1.14, 0.06, 1.04, M.dark, 0, -0.45, 0));

        const fins = [];

        for (let s = -1; s <= 1; s += 2) {
            for (let i = 0; i < 4; i++) {
                fins.push({ x: 0, y: 0.17, z: s * (0.36 + i * 0.045), sx: 0.92, sy: 0.08, sz: 0.012 });
            }
        }

        grp.add(instanced(UNIT_BOX, M.alu, fins));

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 8, 24), M.dark);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.11;
        grp.add(ring);
        grp.add(cyl(0.3, 0.3, 0.02, 24, M.black, 0, 0.1, 0));

        for (let i = 0; i < 4; i++) {
            const a = i * Math.PI / 2;
            const st = box(0.6, 0.015, 0.02, M.dark, 0, 0.12, 0);
            st.rotation.y = a;
            grp.add(st);
        }

        const fan = makeFan(0.27, 7, M.black, M.steel);
        fan.position.y = 0.13;
        grp.add(fan);
        addFan(fan, "y", 14);

        grp.add(box(0.5, 0.03, 0.14, M.accent, 0, 0.1, 0.43));
        addLed(ledColor, 0.45, 0.1, 0.42, 1.6, x, 0.4, grp);

        /* Connettori HV sulla faccia anteriore e di fase sul lato */

        const sx = x < 0 ? -1 : 1;

        const hvc = connector(2, 1, M.orange, M.copper);
        hvc.position.set(-sx * 0.2, -0.12, 0.5);
        grp.add(hvc);

        const phase = connector(3, 1, M.orange, M.copper);
        phase.rotation.y = sx * Math.PI / 2;
        phase.position.set(sx * 0.55, -0.05, 0);
        grp.add(phase);

        if (sx > 0) {
            const lvc = connector(2, 1, M.black, M.gold);
            lvc.position.set(0.28, -0.12, 0.5);
            grp.add(lvc);
        }

        g.add(grp);
        return grp;
    }

    function makeMotor(x, z, sx) {
        const grp = new THREE.Group();
        grp.position.set(x, 0, z);

        grp.add(alongX(cyl(0.42, 0.42, 1.0, 28, M.orange, 0, 0, 0)));
        grp.add(alongX(cyl(0.3, 0.3, 0.12, 20, M.dark, sx * 0.55, 0, 0)));
        grp.add(alongX(cyl(0.3, 0.3, 0.12, 20, M.dark, -sx * 0.55, 0, 0)));
        grp.add(alongX(cyl(0.08, 0.08, 0.4, 14, M.steel, sx * 0.8, 0, 0)));

        const ribs = [];

        for (let i = 0; i < 8; i++) {
            ribs.push({ x: -0.4 + i * 0.115, y: 0, z: 0, sx: 0.88, sy: 0.04, sz: 0.88, rz: Math.PI / 2 });
        }

        const ribMesh = instanced(UNIT_CYL, M.orangeDark, ribs.map((r) => ({ x: r.x, y: 0, z: 0, sx: 0.9, sy: 0.04, sz: 0.9, rz: Math.PI / 2 })));
        grp.add(ribMesh);

        grp.add(box(0.34, 0.14, 0.28, M.dark, 0, 0.5, 0));

        const studs = [];

        for (let i = 0; i < 3; i++) {
            studs.push({ x: (i - 1) * 0.09, y: 0.62, z: 0, sx: 0.05, sy: 0.05, sz: 0.05 });
        }

        grp.add(instanced(UNIT_CYL, M.copper, studs));

        g.add(grp);
        return grp;
    }

    const orangeCols = [0xff6a00, 0xff8c1a, 0xe85c00];

    if (hv) {

        makeInverter(-3.4, -2.1, 0x30e070);
        makeInverter(3.4, -2.1, 0x2f9bff);
        makeMotor(-5.0, -2.1, -1);
        makeMotor(5.0, -2.1, 1);

        /* Cavi HV batteria -> inverter */

        const hvY = 0.1;

        addBundle([
            [-2.1, -0.1, 2.12], [-2.5, 0.0, 2.0], [-3.2, hvY, 1.5], [-3.2, hvY, 0], [-3.2, 0.0, -0.9], [-3.2, -0.12, -1.35]
        ], [0xff6a00, 0xe85c00], 0.075, 0.08, { n: 4, speed: 0.2, color: HVC });

        addBundle([
            [2.1, -0.1, 2.12], [2.5, 0.0, 1.85], [3.2, hvY, 1.5], [3.2, hvY, 0], [3.2, 0.0, -0.9], [3.2, -0.12, -1.35]
        ], [0xff6a00, 0xe85c00], 0.075, 0.08, { n: 4, speed: 0.2, color: HVC, phase: 0.5 });

        /* Cavi di fase inverter -> motore */

        addBundle([
            [-3.98, -0.05, -2.1], [-4.3, 0.15, -2.1], [-4.7, 0.55, -2.1], [-5.0, 0.7, -2.1]
        ], orangeCols, 0.045, 0.06, { n: 2, speed: 0.4, color: HVC });

        addBundle([
            [3.98, -0.05, -2.1], [4.3, 0.15, -2.1], [4.7, 0.55, -2.1], [5.0, 0.7, -2.1]
        ], orangeCols, 0.045, 0.06, { n: 2, speed: 0.4, color: HVC, phase: 0.3 });

        /* Uscita LV DC-DC -> scatola fusibili */

        addBundle([
            [3.68, -0.12, -1.35], [3.8, 0.1, -0.2], [3.8, 0.15, 1.2], [3.5, 0.15, baseZ - 0.1], [3.4, 0.12, baseZ]
        ], [0xd0021b, 0x111214], 0.04, 0.045, { n: 3, speed: 0.22, color: LV });

    } else {

        /* Alternatore */

        const ax = -2.9;
        const az = -1.7;
        const alt = new THREE.Group();
        alt.position.set(ax, 0, az);

        alt.add(alongX(cyl(0.45, 0.45, 0.9, 28, M.alu, 0, 0, 0)));
        alt.add(alongX(cyl(0.47, 0.47, 0.18, 28, M.dark, 0.3, 0, 0)));
        alt.add(alongX(cyl(0.47, 0.47, 0.18, 28, M.dark, -0.3, 0, 0)));

        const vents = [];

        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            vents.push({ x: 0.3, y: Math.sin(a) * 0.47, z: Math.cos(a) * 0.47, sx: 0.12, sy: 0.04, sz: 0.06, rx: -a });
        }

        alt.add(instanced(UNIT_BOX, M.black, vents));

        const pulleyGroup = new THREE.Group();
        pulleyGroup.position.set(-0.62, 0, 0);
        pulleyGroup.add(alongX(cyl(0.2, 0.2, 0.14, 24, M.steel, 0, 0, 0)));
        pulleyGroup.add(alongX(cyl(0.22, 0.22, 0.03, 24, M.steel, -0.06, 0, 0)));
        pulleyGroup.add(alongX(cyl(0.22, 0.22, 0.03, 24, M.steel, 0.06, 0, 0)));
        alt.add(pulleyGroup);
        fans.push({ spin: pulleyGroup, speed: 18, axis: "x" });

        /* Ventola posteriore */

        const fanWrap = new THREE.Group();
        fanWrap.position.set(0.55, 0, 0);
        fanWrap.rotation.z = Math.PI / 2;
        const afan = makeFan(0.38, 9, M.dark, M.steel);
        fanWrap.add(afan);
        alt.add(fanWrap);
        fans.push({ spin: afan, speed: 18 });

        alt.add(box(0.2, 0.14, 0.3, M.black, -0.05, 0.5, 0));
        alt.add(cyl(0.05, 0.05, 0.12, 10, M.steel, 0.1, 0.55, 0.0));
        alt.add(box(0.16, 0.05, 0.4, M.accent, -0.3, 0.47, 0));

        const mount = box(0.3, 0.12, 0.7, M.alu, -0.2, -0.46, 0);
        alt.add(mount);

        g.add(alt);

        /* Motorino di avviamento */

        const sx0 = 2.9;
        const st = new THREE.Group();
        st.position.set(sx0, 0, -1.7);

        st.add(alongX(cyl(0.3, 0.3, 0.8, 24, M.alu, 0, 0, 0)));
        st.add(alongX(cyl(0.32, 0.32, 0.1, 24, M.dark, 0.35, 0, 0)));
        st.add(alongX(cyl(0.2, 0.28, 0.4, 20, M.alu, -0.55, 0, 0)));
        st.add(alongX(cyl(0.16, 0.16, 0.55, 18, M.dark, 0.0, 0.4, 0)));
        st.add(alongX(cyl(0.12, 0.12, 0.1, 14, M.alu, 0.32, 0.4, 0)));
        st.add(cyl(0.05, 0.05, 0.14, 10, M.steel, 0.28, 0.55, 0));
        st.add(cyl(0.05, 0.05, 0.14, 10, M.steel, 0.12, 0.55, -0.08));
        st.add(alongX(cyl(0.07, 0.07, 0.3, 12, M.steel, -0.85, 0, 0)));

        const startGear = cyl(0.14, 0.14, 0.08, 14, M.steel, -1.0, 0, 0);
        alongX(startGear);
        st.add(startGear);

        g.add(st);

        /* Cavi di potenza */

        addWire([[-2.8, 0.58, -1.7], [-2.3, 0.8, -0.6], [-1.0, 0.95, 0.5], [0, 0.97, 0.6], [0.9, 0.75, 0.52], [1.0, 0.7, 0.42]], 0.07, 0xd0021b, { n: 3, speed: 0.2, color: LV });
        addWire([[-1.0, 0.7, 0.42], [-1.4, 0.55, 0.25], [-1.9, 0.3, -0.5], [-2.5, 0.0, -1.0], [-2.6, -0.12, -1.35]], 0.07, 0x111214);
        addWire([[1.0, 0.7, 0.42], [1.0, 0.85, 0.3], [2.0, 0.7, -0.4], [2.8, 0.6, -1.2], [3.0, 0.58, -1.7]], 0.075, 0xd0021b, { n: 3, speed: 0.22, color: LV });
    }

    /* ===== ALIMENTAZIONE BATTERIA/FUSIBILI -> CENTRALINE ===== */

    if (!hv) {
        addBundle([
            [1.0, 0.7, 0.42], [1.5, 0.9, 1.1], [2.3, 0.5, 1.8], [2.75, 0.22, baseZ - 0.55]
        ], [0xd0021b, 0xd0021b], 0.05, 0.055, { n: 3, speed: 0.24, color: LV });
    }

    const feedColors = [0xd0021b, 0x111214, 0xe6c200, 0x1f7bd6, 0x2fa64a];

    addBundle([
        [fx - 0.65, 0.12, baseZ], [1.85, 0.3, baseZ - 0.45], [1.3, 0.25, baseZ - 0.55]
    ], feedColors, 0.022, 0.05, { n: 2, speed: 0.3, color: LV, phase: 0.1 });

    addBundle([
        [0.9, 0.1, baseZ - ecuD / 2 - 0.15], [0.55, 0.32, baseZ - 0.75], [0.2, 0.1, baseZ - ecuD / 2 - 0.15]
    ], feedColors.slice(0, 4), 0.02, 0.045, { n: 2, speed: 0.3, color: LV, phase: 0.3 });

    addBundle([
        [-0.2, 0.1, baseZ - ecuD / 2 - 0.15], [-0.55, 0.32, baseZ - 0.75], [-0.9, 0.1, baseZ - ecuD / 2 - 0.15]
    ], feedColors.slice(0, 4), 0.02, 0.045, { n: 2, speed: 0.3, color: LV, phase: 0.6 });

    /* ===== SENSORI ===== */

    const sensZ = baseZ + 1.15;
    const hub = new THREE.Vector3(0.15, 0.1, baseZ + ecuD / 2 + 0.17);

    function sensorCable(sx, sy, color) {
        addBundle([
            [sx, sy, sensZ], [sx * 0.8, sy + 0.1, sensZ - 0.35], [sx * 0.2 + 0.1, 0.18, baseZ + 0.7], [hub.x, hub.y, hub.z]
        ], [color, 0x111214], 0.014, 0.018, { n: 1, speed: 0.3, color: SIG, phase: sx * 0.1 });
    }

    /* Sonda lambda */

    {
        const x = -1.6;
        g.add(cyl(0.06, 0.06, 0.05, 6, M.steel, x, 0.08, sensZ));
        g.add(cyl(0.035, 0.035, 0.26, 12, M.steel, x, 0.24, sensZ));
        g.add(cyl(0.03, 0.03, 0.12, 12, M.dark, x, -0.02, sensZ));
        g.add(cyl(0.045, 0.045, 0.06, 12, M.black, x, 0.4, sensZ));
        sensorCable(x, 0.43, 0xe6c200);
    }

    /* Sensore giri (pick-up) */

    {
        const x = -0.5;
        g.add(cyl(0.05, 0.05, 0.22, 14, M.black, x, 0.18, sensZ));
        g.add(box(0.18, 0.02, 0.1, M.steel, x, 0.08, sensZ));
        g.add(cyl(0.025, 0.025, 0.1, 10, M.alu, x, 0.0, sensZ));
        g.add(cyl(0.06, 0.06, 0.04, 14, M.accent, x, 0.31, sensZ));
        sensorCable(x, 0.33, 0x2fa64a);
    }

    /* Sensore temperatura */

    {
        const x = 0.6;
        g.add(cyl(0.065, 0.065, 0.05, 6, M.brass, x, 0.07, sensZ));
        g.add(cyl(0.04, 0.04, 0.12, 12, M.brass, x, -0.01, sensZ));
        g.add(cyl(0.05, 0.05, 0.14, 12, M.black, x, 0.17, sensZ));
        g.add(box(0.1, 0.06, 0.08, M.black, x, 0.28, sensZ));
        sensorCable(x, 0.3, 0x1f7bd6);
    }

    /* Sensore pressione */

    {
        const x = 1.6;
        g.add(box(0.14, 0.2, 0.12, M.black, x, 0.17, sensZ));
        g.add(cyl(0.035, 0.035, 0.12, 12, M.steel, x, 0.01, sensZ));
        g.add(box(0.1, 0.04, 0.02, M.accent, x, 0.2, sensZ + 0.07));
        g.add(box(0.1, 0.05, 0.08, M.black, x, 0.3, sensZ));
        sensorCable(x, 0.33, 0xff8c00);
    }

    /* ===== BOBINE DI ACCENSIONE E MINI CABLAGGIO ===== */

    const coilZ = baseZ + 2.2;
    const trunkZ = baseZ + 1.65;
    const sp = Math.min(0.5, 4.6 / cyls);
    const coilBody = [];
    const coilBoot = [];
    const coilCap = [];
    const coilRing = [];
    const coilBolt = [];

    for (let i = 0; i < cyls; i++) {
        const x = (i - (cyls - 1) / 2) * sp;
        coilBoot.push({ x, y: 0.15, z: coilZ, sx: 0.11, sy: 0.14, sz: 0.11 });
        coilBody.push({ x, y: 0.38, z: coilZ, sx: 0.17, sy: 0.42, sz: 0.17 });
        coilRing.push({ x, y: 0.55, z: coilZ, sx: 0.2, sy: 0.03, sz: 0.2, color: p.accent });
        coilCap.push({ x, y: 0.61, z: coilZ - 0.02, sx: 0.15, sy: 0.1, sz: 0.2 });
        coilBolt.push({ x: x + 0.12, y: 0.12, z: coilZ + 0.1, sx: 0.04, sy: 0.04, sz: 0.04 });

        g.add(new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
                new THREE.Vector3(x, 0.4, trunkZ),
                new THREE.Vector3(x, 0.55, trunkZ + 0.25),
                new THREE.Vector3(x, 0.62, coilZ - 0.12)
            ]), 8, 0.012, 5, false),
            wireMat(i % 2 ? 0x2fa64a : 0xe6c200)
        ));
    }

    g.add(box(cyls * sp + 0.25, 0.04, 0.3, M.alu, 0, 0.08, coilZ));
    g.add(instanced(UNIT_CYL, M.rubber, coilBoot));
    g.add(instanced(UNIT_CYL, M.black, coilBody));
    g.add(instanced(UNIT_CYL, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.4 }), coilRing));
    g.add(instanced(UNIT_BOX, M.black, coilCap));
    g.add(instanced(UNIT_HEX, M.steel, coilBolt));

    const xl = -((cyls - 1) / 2) * sp;

    addBundle([
        [-1.3, 0.1, baseZ + ecuD / 2 + 0.17], [-1.5, 0.3, baseZ + 1.0], [xl - 0.1, 0.4, trunkZ], [0, 0.4, trunkZ], [-xl + 0.1, 0.4, trunkZ]
    ], [0xd0021b, 0x111214, 0xe6c200, 0x2fa64a], 0.02, 0.035, { n: 3, speed: 0.22, color: SIG, phase: 0.2 });

    /* ===== FASCETTE E IMPULSI ===== */

    if (ties.length) {
        g.add(instanced(UNIT_RING, M.black, ties));
    }

    let total = 0;
    paths.forEach((pa) => { total += pa.n; });

    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const pulseMesh = new THREE.InstancedMesh(UNIT_SPHERE, pulseMat, total);
    pulseMesh.frustumCulled = false;

    let pi0 = 0;

    paths.forEach((pa) => {
        for (let k = 0; k < pa.n; k++) {
            pulseMesh.setColorAt(pi0++, _c.set(pa.color));
        }
    });

    if (pulseMesh.instanceColor) {
        pulseMesh.instanceColor.needsUpdate = true;
    }

    g.add(pulseMesh);

    /* ===== ANIMAZIONE ===== */

    g.userData.update = (t) => {

        /* Impulsi lungo i cavi */

        let idx = 0;

        for (let i = 0; i < paths.length; i++) {
            const pa = paths[i];
            const pts = pa.pts;
            const last = pts.length - 1;

            for (let k = 0; k < pa.n; k++) {
                const u = (((t * pa.speed + k / pa.n + pa.phase) % 1) + 1) % 1;
                const f = u * last;
                const j = Math.floor(f);
                _p.lerpVectors(pts[j], pts[Math.min(j + 1, last)], f - j);

                const s = pa.size * (0.25 + 0.75 * Math.sin(Math.PI * u));
                _m4.makeScale(s, s, s).setPosition(_p);
                pulseMesh.setMatrixAt(idx++, _m4);
            }
        }

        pulseMesh.instanceMatrix.needsUpdate = true;

        /* LED di stato */

        for (let i = 0; i < leds.length; i++) {
            const l = leds[i];
            const ph = ((t * l.freq + l.phase) % 1 + 1) % 1;
            l.m.emissiveIntensity = ph < l.duty ? 2.4 : 0.12;
        }

        /* Ventole e pulegge */

        for (let i = 0; i < fans.length; i++) {
            const f = fans[i];

            if (f.axis === "x") {
                f.spin.rotation.x = t * f.speed;
            } else {
                f.spin.rotation.y = t * f.speed;
            }
        }

        /* Indicatore di carica */

        const lvl = 0.5 + 0.5 * Math.sin(t * 0.7);

        if (socSegs) {
            for (let i = 0; i < socSegs.length; i++) {
                const on = lvl * 5 > i;
                const pulse = i === Math.floor(lvl * 5) ? 0.6 + 0.6 * Math.sin(t * 6) : 0;
                socSegs[i].emissiveIntensity = on ? 1.8 : Math.max(0.05, pulse);
            }
        }

        if (socGlow) {
            socGlow.emissiveIntensity = 0.6 + 0.9 * (0.5 + 0.5 * Math.sin(t * 2.2));
        }

        if (eye) {
            eye.emissiveIntensity = 0.5 + 1.5 * (0.5 + 0.5 * Math.sin(t * 2.5));
        }
    };

    g.userData.update(0);

    return g;
}
