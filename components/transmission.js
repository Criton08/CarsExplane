import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mat, mesh, bar, spring, pipe } from "./common.js";

/* =========================================================
   TRASMISSIONE
   Asse lungo X: frizione/campana verso -X, differenziale verso +X,
   semiassi lungo +-Z. Ingranaggi con denti reali, sincronizzatori,
   forcelle, frizione (DCT / monodisco / AMT), differenziale e semiassi.
   ========================================================= */

const TAU = Math.PI * 2;

/* ===== QUOTE PRINCIPALI ===== */

const PY = 0.15;            /* quota asse albero primario */
const SY = -0.6;            /* quota asse albero secondario / differenziale */
const DD = 0.75;            /* interasse primario-secondario */
const ZT = 46;              /* somma denti di una coppia */
const MOD = (2 * DD) / ZT;  /* modulo degli ingranaggi */
const GW = 0.1;             /* larghezza ingranaggi */
const XD = 2.65;            /* posizione X del differenziale */
const X0 = -1.62;           /* inizio carter cambio */
const X1 = 1.75;            /* fine carter cambio */
const CY = -0.24;           /* centro verticale sezione carter */
const HW = 0.88;            /* semi-larghezza carter (Z) */
const HH = 1.04;            /* semi-altezza carter (Y) */

/* ===== UTILITY GEOMETRICHE (con cache) ===== */

const cache = new Map();

function cached(key, make) {
    if (!cache.has(key)) {
        cache.set(key, make());
    }
    return cache.get(key);
}

function cylX(r, len, seg = 20, r2 = r) {
    return cached(`cx${r}_${r2}_${len}_${seg}`, () => {
        const geo = new THREE.CylinderGeometry(r2, r, len, seg);
        geo.rotateZ(-Math.PI / 2);
        return geo;
    });
}

function cylZ(r, len, seg = 20, r2 = r) {
    return cached(`cz${r}_${r2}_${len}_${seg}`, () => {
        const geo = new THREE.CylinderGeometry(r2, r, len, seg);
        geo.rotateX(Math.PI / 2);
        return geo;
    });
}

function latheX(pts, seg = 48, phiStart = 0, phiLen = TAU) {
    const geo = new THREE.LatheGeometry(pts.map(([r, a]) => new THREE.Vector2(r, a)), seg, phiStart, phiLen);
    geo.rotateZ(-Math.PI / 2);
    return geo;
}

function latheZ(pts, seg = 36) {
    const geo = new THREE.LatheGeometry(pts.map(([r, a]) => new THREE.Vector2(r, a)), seg);
    geo.rotateX(Math.PI / 2);
    return geo;
}

/* Anello (o disco se rin = 0) estruso */

function ring(rout, rin, w, axisZ = false, seg = 40) {
    return cached(`ring${rout}_${rin}_${w}_${axisZ}_${seg}`, () => {
        const s = new THREE.Shape();
        s.absarc(0, 0, rout, 0, TAU, false);

        if (rin > 0) {
            const h = new THREE.Path();
            h.absarc(0, 0, rin, 0, TAU, true);
            s.holes.push(h);
        }

        const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: seg });
        geo.translate(0, 0, -w / 2);

        if (!axisZ) {
            geo.rotateY(Math.PI / 2);
        }

        return geo;
    });
}

/* Ingranaggio a denti dritti: dente centrato su angolo 0 */

function gearGeo(z, m, w, hole, dep = 1, axisZ = false) {
    return cached(`gear${z}_${m}_${w}_${hole}_${dep}_${axisZ}`, () => {
        const pr = (m * z) / 2;
        const ro = pr + m * dep;
        const rr = pr - 1.25 * m * dep;
        const step = TAU / z;
        const s = new THREE.Shape();
        const prof = [[-0.29, rr], [-0.15, ro], [0.15, ro], [0.29, rr]];
        let first = true;

        for (let i = 0; i < z; i++) {
            for (const [da, r] of prof) {
                const a = i * step + da * step;
                const x = Math.cos(a) * r;
                const y = Math.sin(a) * r;

                if (first) {
                    s.moveTo(x, y);
                    first = false;
                } else {
                    s.lineTo(x, y);
                }
            }
        }

        s.closePath();

        if (hole > 0) {
            const h = new THREE.Path();
            h.absarc(0, 0, hole, 0, TAU, true);
            s.holes.push(h);
        }

        const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 1 });
        geo.translate(0, 0, -w / 2);

        if (!axisZ) {
            geo.rotateY(Math.PI / 2);
        }

        return geo;
    });
}

/* Percorso rettangolo arrotondato (forma nel piano YZ, x_forma = -Z) */

function rrectPath(path, cy, hw, hh, r) {
    path.moveTo(-hw + r, cy - hh);
    path.lineTo(hw - r, cy - hh);
    path.absarc(hw - r, cy - hh + r, r, -Math.PI / 2, 0, false);
    path.lineTo(hw, cy + hh - r);
    path.absarc(hw - r, cy + hh - r, r, 0, Math.PI / 2, false);
    path.lineTo(-hw + r, cy + hh);
    path.absarc(-hw + r, cy + hh - r, r, Math.PI / 2, Math.PI, false);
    path.lineTo(-hw, cy - hh + r);
    path.absarc(-hw + r, cy - hh + r, r, Math.PI, Math.PI * 1.5, false);
    return path;
}

function solidX(shape, depth) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
    geo.translate(0, 0, -depth / 2);
    geo.rotateY(Math.PI / 2);
    return geo;
}

function rrectRing(ow, oh, iw, ih, r1, r2) {
    const s = rrectPath(new THREE.Shape(), CY, ow, oh, r1);
    s.holes.push(rrectPath(new THREE.Path(), CY, iw, ih, r2));
    return s;
}

/* Fase iniziale di B affinche' ingrani con A (beta = atan2(z, y) della direzione A->B) */

function meshPhase(phiA, zA, betaAB, zB) {
    const pitchA = TAU / zA;
    const off = (((betaAB - (phiA - Math.PI / 2)) % pitchA) + pitchA) % pitchA;
    const fA = off / pitchA;
    const fB = (((0.5 - fA) % 1) + 1) % 1;

    return betaAB + Math.PI + Math.PI / 2 - (fB * TAU) / zB;
}

function smooth(a, b, x) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
}

/* ===== COSTRUZIONE ===== */

export function buildTransmission(p) {

    const N = Math.max(6, Math.min(8, Math.round(p.gears || 6)));
    const trans = p.trans === "manual" || p.trans === "amt" ? p.trans : "dct";
    const dct = trans === "dct";
    const hybrid = !!p.hybrid;

    const root = new THREE.Group();

    /* ----- Materiali (riusati) ----- */

    const ds = THREE.DoubleSide;
    const mt = (col, me, ro, ex = {}) => mat(col, me, ro, { side: ds, ...ex });

    const T = {
        steel: mt(0xc9ccd2, 0.85, 0.28),
        dsteel: mt(0x80858d, 0.85, 0.38),
        alu: mt(0xa4a9b1, 0.6, 0.42),
        aluD: mt(0x6f747c, 0.6, 0.5),
        bronze: mt(0xb88a4a, 0.85, 0.32),
        dark: mt(0x1c1e23, 0.4, 0.55),
        rubber: mt(0x15161a, 0.1, 0.9),
        fric: mt(0x4a3a2c, 0.15, 0.9),
        copper: mt(0xb8602a, 0.9, 0.3),
        accent: mt(p.accent, 0.4, 0.35),
        orange: mt(0xff6a00, 0.35, 0.4),
        oil: mt(0xd9a21b, 0.1, 0.2, { transparent: true, opacity: 0.3, depthWrite: false }),
        glass: mt(0xaab4c0, 0.3, 0.3, { transparent: true, opacity: 0.13, depthWrite: false }),
        glassA: mt(0xaab4c0, 0.3, 0.3, { transparent: true, opacity: 0.22, depthWrite: false })
    };

    const put = (parent, geo, material, x = 0, y = 0, z = 0) => {
        const m = mesh(geo, material, x, y, z);
        parent.add(m);
        return m;
    };

    /* Istanze (bulloni, sfere, ecc.). list: [x, y, z, rx, ry, rz] */

    const inst = (parent, geo, material, list) => {
        const im = new THREE.InstancedMesh(geo, material, list.length);
        const o = new THREE.Object3D();

        list.forEach((q, i) => {
            o.position.set(q[0], q[1], q[2]);
            o.rotation.set(q[3] || 0, q[4] || 0, q[5] || 0);
            o.updateMatrix();
            im.setMatrixAt(i, o.matrix);
        });

        im.frustumCulled = false;
        parent.add(im);
        return im;
    };

    const boltX = cylX(0.032, 0.03, 6);
    const boltZ = cylZ(0.032, 0.03, 6);

    /* Gruppi animati */

    const prim = new THREE.Group();
    prim.position.set(0, PY, 0);
    root.add(prim);

    const sec = new THREE.Group();
    sec.position.set(0, SY, 0);
    root.add(sec);

    const free = [];    /* ingranaggi liberi: { g, p0, k } -> rotation.x = p0 + k * angoloPrimario */
    const syn = [];     /* sincronizzatori */

    /* ===== LAYOUT INGRANAGGI ===== */

    const P = Math.ceil(N / 2);
    const order = [];

    if (dct) {
        for (let g = 2; g <= N; g += 2) order.push(g);
        for (let g = 1; g <= N; g += 2) order.push(g);
    } else {
        for (let g = 1; g <= N; g++) order.push(g);
    }

    const slotX = (s) => -1.15 + 0.62 * (s >> 1) + 0.4 * (s & 1);
    const zpOf = (g) => Math.round(14 + ((g - 1) * 16) / (N - 1));
    const xRev = -1.15 + 0.62 * (P - 1) + 0.4 + 0.34;
    const evens = Math.floor(N / 2);
    const tubeEnd = slotX(evens - 1) + 0.12;
    const xMidWall = -1.15 + 0.62 * Math.ceil(P / 2) - 0.11;

    /* Retromarcia: pignone su primario, rinvio, ingranaggio su secondario */

    const zpR = 14;
    const zsR = ZT - zpR;
    const zI = 10;
    const rP = (MOD * zpR) / 2;
    const rS = (MOD * zsR) / 2;
    const rI = (MOD * zI) / 2;
    const d1 = rP + rI;
    const d2 = rS + rI;
    const yI = (d2 * d2 - d1 * d1 - SY * SY + PY * PY) / (2 * (PY - SY));
    const zIdl = Math.sqrt(Math.max(d1 * d1 - (yI - PY) * (yI - PY), 0.01));

    /* ===== CARTER A SEZIONE ===== */

    const casing = new THREE.Group();
    root.add(casing);

    const lenC = X1 - X0;

    put(casing, solidX(rrectRing(HW, HH, HW - 0.04, HH - 0.04, 0.5, 0.46), lenC), T.glass, (X0 + X1) / 2);

    /* Flange anteriore e posteriore con bulloni */

    [X0, X1].forEach((x) => {
        put(casing, solidX(rrectRing(HW + 0.11, HH + 0.11, HW - 0.03, HH - 0.03, 0.58, 0.46), 0.09), T.alu, x);

        const pts = rrectPath(new THREE.Shape(), CY, HW + 0.055, HH + 0.055, 0.55).getSpacedPoints(38);
        const list = [];

        for (let i = 0; i < pts.length - 1; i++) {
            list.push([x + (x < 0 ? 0.055 : -0.055), pts[i].y, -pts[i].x]);
        }

        inst(casing, boltX, T.dark, list);
    });

    /* Nervature perimetrali in corrispondenza delle pareti portanti */

    const xWalls = [-1.5, xMidWall, 1.7];

    xWalls.forEach((x) => {
        put(casing, solidX(rrectRing(HW + 0.05, HH + 0.05, HW - 0.01, HH - 0.01, 0.52, 0.46), 0.05), T.aluD, x);
    });

    /* Nervature longitudinali */

    [-0.3, 0, 0.3].forEach((z) => put(casing, new THREE.BoxGeometry(3.3, 0.05, 0.05), T.aluD, 0.05, CY + HH + 0.02, z));
    [-1, 1].forEach((sd) => {
        [-0.5, -0.15, 0.2].forEach((y) => put(casing, new THREE.BoxGeometry(3.3, 0.05, 0.05), T.aluD, 0.05, y, sd * (HW + 0.02)));
    });

    /* Coppa olio con tappo di scarico e alette */

    put(casing, new THREE.BoxGeometry(2.9, 0.16, 1.5), T.aluD, 0.05, CY - HH - 0.06, 0);
    put(casing, cylZ(0.05, 0.06, 6), T.dark, 0.9, CY - HH - 0.14, 0.55).rotation.x = 0;
    for (let i = 0; i < 7; i++) {
        put(casing, new THREE.BoxGeometry(0.04, 0.1, 1.54), T.aluD, -1.2 + i * 0.4, CY - HH - 0.08, 0);
    }

    /* Olio (livello nel fondo) */

    put(casing, new THREE.BoxGeometry(3.2, 0.14, 1.64), T.oil, 0.065, CY - HH + 0.08, 0);

    /* ===== CUSCINETTI (registro, serve anche per i fori delle pareti) ===== */

    const brg = [];     /* [x, y, z, rInterno, rotante?] */

    brg.push([-1.5, PY, 0, dct ? 0.115 : 0.07]);
    brg.push([xMidWall, PY, 0, xMidWall < tubeEnd && dct ? 0.115 : 0.07]);
    brg.push([1.7, PY, 0, 0.07]);
    brg.push([-1.5, SY, 0, 0.09]);
    brg.push([xMidWall, SY, 0, 0.09]);
    brg.push([1.7, SY, 0, 0.09]);
    brg.push([-1.5, yI, zIdl, 0.04]);
    brg.push([1.7, yI, zIdl, 0.04]);

    /* ===== PARETI PORTANTI ===== */

    const railY = -0.45;
    const railZs = [-0.78, -0.58, 0.58, 0.78];

    xWalls.forEach((x) => {
        const s = rrectPath(new THREE.Shape(), CY, HW - 0.02, HH - 0.02, 0.48);

        brg.filter((b) => Math.abs(b[0] - x) < 0.01).forEach((b) => {
            const h = new THREE.Path();
            h.absarc(-b[2], b[1], b[3] + 0.12, 0, TAU, true);
            s.holes.push(h);
        });

        /* fori per le aste dei selettori */
        railZs.forEach((z) => {
            const h = new THREE.Path();
            h.absarc(-z, railY, 0.045, 0, TAU, true);
            s.holes.push(h);
        });

        /* alleggerimenti */
        [[0.58, 0.5], [0.58, -0.5], [-0.98, 0.42], [-0.98, -0.42]].forEach(([y, z]) => {
            const h = new THREE.Path();
            h.absarc(-z, y, 0.11, 0, TAU, true);
            s.holes.push(h);
        });

        put(casing, solidX(s, 0.04), T.alu, x);
    });

    /* Bulloni/cuscinetti */

    const ballGeo = cached("ball", () => new THREE.SphereGeometry(0.018, 8, 6));

    brg.forEach((b) => {
        const [x, y, z, rin] = b;

        put(casing, ring(rin + 0.11, rin + 0.075, 0.07), T.dsteel, x, y, z);
        put(casing, ring(rin + 0.17, rin + 0.11, 0.05), T.aluD, x, y, z);

        const balls = [];
        const nb = 10;

        for (let i = 0; i < nb; i++) {
            const a = (i / nb) * TAU;
            balls.push([x, y + Math.cos(a) * (rin + 0.058), z + Math.sin(a) * (rin + 0.058)]);
        }

        inst(casing, ballGeo, T.steel, balls);
    });

    /* ===== CAMPANA FRIZIONE ===== */

    const bellPts = hybrid
        ? [[1.22, -3.0], [1.22, -2.0], [0.97, -1.8], [0.95, -1.62]]
        : [[0.84, -3.0], [0.88, -2.8], [0.95, -2.1], [0.95, -1.62]];
    const bellR = hybrid ? 1.22 : 0.88;
    const bell = new THREE.Group();

    bell.position.set(0, PY, 0);
    root.add(bell);

    put(bell, latheX(bellPts, 56), T.glassA);
    put(bell, ring(bellR + 0.08, bellR - 0.02, 0.07), T.alu, -2.97);
    put(bell, ring(1.05, 0.9, 0.07), T.alu, -1.62);

    {
        const list = [];
        const nb = hybrid ? 18 : 12;

        for (let i = 0; i < nb; i++) {
            const a = (i / nb) * TAU;
            list.push([-2.93, Math.cos(a) * (bellR + 0.03), Math.sin(a) * (bellR + 0.03)]);
        }

        inst(bell, boltX, T.dark, list);

        const l2 = [];

        for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU;
            l2.push([-1.58, Math.cos(a) * 0.98, Math.sin(a) * 0.98]);
        }

        inst(bell, boltX, T.dark, l2);
    }

    /* Nervature della campana */

    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.26;
        const rib = put(bell, new THREE.BoxGeometry(1.1, 0.04, 0.04), T.aluD, -2.2, Math.cos(a) * 0.95, Math.sin(a) * 0.95);
        rib.rotation.x = -a + Math.PI / 2;
    }

    /* ===== VOLANO BIMASSA E FLANGIA MANOVELLA ===== */

    put(prim, ring(0.38, 0.1, 0.07), T.dsteel, -2.93);
    inst(prim, boltX, T.dark, [0, 1, 2, 3, 4, 5].map((i) => [-2.88, Math.cos(i * TAU / 6) * 0.27, Math.sin(i * TAU / 6) * 0.27]));
    put(prim, ring(0.78, 0.18, 0.1), T.dsteel, -2.82);
    put(prim, gearGeo(72, 0.0222, 0.05, 0.75, 0.9), T.steel, -2.82);

    /* molle ad arco del volano bimassa */

    const arcGeo = cached("dmfArc", () => {
        const g = new THREE.TorusGeometry(0.58, 0.036, 8, 28, Math.PI * 0.75);
        g.rotateY(Math.PI / 2);
        return g;
    });

    [0, 1].forEach((i) => {
        const a = put(prim, arcGeo, T.dsteel, -2.72);
        a.rotation.x = i * Math.PI + 0.3;
    });

    put(prim, ring(0.72, 0.2, 0.07), T.steel, -2.62);
    inst(prim, boltX, T.dark, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [-2.57, Math.cos(i * TAU / 8) * 0.62, Math.sin(i * TAU / 8) * 0.62]));

    /* ===== ALBERO PRIMARIO ===== */

    const xEnd = 1.72;

    put(prim, cylX(0.07, xEnd + 2.55), T.steel, (xEnd - 2.55) / 2);

    if (dct) {
        const tLen = tubeEnd + 1.95;
        put(prim, cylX(0.115, tLen), T.dsteel, (tubeEnd - 1.95) / 2);
    }

    /* cuscinetti rotanti (anelli interni) */

    brg.filter((b) => b[1] === PY).forEach((b) => {
        put(prim, ring(b[3] + 0.04, b[3], 0.08), T.steel, b[0], 0, 0);
    });

    /* ===== ALBERO SECONDARIO ===== */

    put(sec, cylX(0.09, 3.95), T.steel, 0.95);

    brg.filter((b) => b[1] === SY).forEach((b) => {
        put(sec, ring(b[3] + 0.04, b[3], 0.08), T.steel, b[0], 0, 0);
    });

    /* ===== COPPIE DI INGRANAGGI, SINCRONIZZATORI, FORCELLE ===== */

    const gearInfo = {};
    const forkGeo = (sgn) => cached(`fork${sgn}`, () => {
        const g = new THREE.TorusGeometry(0.255, 0.022, 8, 20, Math.PI);
        g.rotateY(Math.PI / 2);
        g.rotateX(sgn * Math.PI / 2);
        return g;
    });

    const dogGeo = gearGeo(18, 0.016, 0.03, 0.1, 1);
    const coneGeo = cylX(0.16, 0.05, 20, 0.12);

    order.forEach((g, s) => {
        const x = slotX(s);
        const zp = zpOf(g);
        const zs = ZT - zp;
        const dir = s & 1 ? 1 : -1;     /* lato del sincronizzatore: -1 = verso sinistra */

        gearInfo[g] = { pair: s >> 1, dir, zp, zs };

        /* pignone fisso sul primario */
        put(prim, gearGeo(zp, MOD, GW, 0.12), T.steel, x);
        put(prim, cylX(0.14, 0.12, 18), T.dsteel, x);

        /* ingranaggio folle sul secondario */
        const fg = new THREE.Group();
        fg.position.set(x, SY, 0);
        root.add(fg);

        put(fg, gearGeo(zs, MOD, GW, 0.13), T.accent);
        put(fg, cylX(0.15, 0.13, 18), T.dsteel);
        put(fg, cylX(0.115, 0.14, 16), T.bronze);
        put(fg, dogGeo, T.dsteel, -dir * 0.085);
        put(fg, coneGeo, T.bronze, -dir * 0.12).scale.x = dir > 0 ? -1 : 1;

        free.push({ g: fg, p0: meshPhase(1.5 * Math.PI, zp, Math.PI, zs), k: -zp / zs });
    });

    /* sincronizzatori e forcelle (uno per coppia) */

    const hubGeo = gearGeo(20, 0.0085 * 2, 0.1, 0.09, 1);
    const sleeveGeo = ring(0.215, 0.17, 0.11);
    const flangeGeo = ring(0.255, 0.215, 0.016);

    for (let pi = 0; pi < P; pi++) {
        const xs = -1.15 + 0.62 * pi + 0.2;

        /* mozzo fisso sull'albero */
        put(sec, hubGeo, T.dsteel, xs);

        /* manicotto mobile */
        const sleeve = new THREE.Group();
        sleeve.position.set(xs, 0, 0);
        sec.add(sleeve);
        put(sleeve, sleeveGeo, T.steel);
        put(sleeve, flangeGeo, T.steel, -0.036);
        put(sleeve, flangeGeo, T.steel, 0.036);

        /* forcella con collare sull'asta */
        const rz = railZs[pi % 4];
        const sgn = rz > 0 ? 1 : -1;
        const fork = new THREE.Group();

        fork.position.set(xs, SY, 0);
        root.add(fork);
        put(fork, forkGeo(sgn), T.accent);
        fork.add(bar(new THREE.Vector3(0, 0, sgn * 0.255), new THREE.Vector3(0, railY - SY, rz), 0.02, T.steel));
        put(fork, cylX(0.052, 0.1, 14), T.dsteel, 0, railY - SY, rz);

        syn.push({ sleeve, fork, x0: xs, pos: 0 });
    }

    /* aste dei selettori */

    railZs.slice(0, P).concat([]).forEach((z, i) => {
        void i;
    });

    for (let i = 0; i < Math.min(P, 4); i++) {
        put(root, cylX(0.03, 3.25, 12), T.steel, 0.075, railY, railZs[i]);
    }

    /* ===== RETROMARCIA ===== */

    {
        put(prim, gearGeo(zpR, MOD, GW, 0.12), T.steel, xRev);
        put(prim, cylX(0.14, 0.12, 18), T.dsteel, xRev);

        const phI = meshPhase(1.5 * Math.PI, zpR, Math.atan2(zIdl, yI - PY), zI);
        const phS = meshPhase(phI, zI, Math.atan2(-zIdl, SY - yI), zsR);

        const ig = new THREE.Group();
        ig.position.set(xRev, yI, zIdl);
        root.add(ig);
        put(ig, gearGeo(zI, MOD, GW, 0.04), T.dsteel);
        put(ig, cylX(0.07, 0.14, 12), T.bronze);
        put(root, cylX(0.04, 3.32, 12), T.steel, 0.04, yI, zIdl);
        free.push({ g: ig, p0: phI, k: -zpR / zI });

        const rg = new THREE.Group();
        rg.position.set(xRev, SY, 0);
        root.add(rg);
        put(rg, gearGeo(zsR, MOD, GW, 0.13), T.dsteel);
        put(rg, cylX(0.15, 0.13, 18), T.dsteel);
        put(rg, cylX(0.115, 0.14, 16), T.bronze);
        free.push({ g: rg, p0: phS, k: zpR / zsR });
    }

    /* ===== POMPA OLIO (a ingranaggi), FILTRO E CONDOTTI ===== */

    {
        const px = -1.36;
        const zA = 10;
        const mP = 0.026;

        put(prim, gearGeo(zA, mP, 0.07, 0.07, 1), T.steel, px);

        const dg = new THREE.Group();
        dg.position.set(px, PY, 0.26);
        root.add(dg);
        put(dg, gearGeo(zA, mP, 0.07, 0.025, 1), T.steel);
        put(dg, cylX(0.025, 0.14, 8), T.dsteel);
        free.push({ g: dg, p0: meshPhase(1.5 * Math.PI, zA, Math.PI / 2, zA), k: -1 });

        put(root, new THREE.BoxGeometry(0.2, 0.46, 0.8), T.glassA, px, PY, 0.13);
        put(root, new THREE.BoxGeometry(0.05, 0.5, 0.86), T.alu, px - 0.12, PY, 0.13);

        /* filtro olio esterno e tubazioni */
        const fil = put(root, new THREE.CylinderGeometry(0.16, 0.16, 0.5, 24), T.accent, -0.55, -0.9, 1.22);
        put(root, new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24), T.dsteel, -0.55, -0.62, 1.22);
        void fil;

        root.add(pipe([[px, PY - 0.2, 0.5], [px, PY - 0.35, 0.95], [-0.9, -0.5, 1.25], [-0.55, -0.62, 1.25]], 0.035, T.rubber));
        root.add(pipe([[-0.55, -1.15, 1.22], [-0.9, -1.3, 1.1], [-1.3, -1.2, 0.5], [px, PY - 0.2, 0.3]], 0.03, T.rubber));
        root.add(pipe([[px, PY - 0.22, 0.2], [-1.3, -1.1, 0.1], [-1.2, -1.22, 0.0]], 0.025, T.dsteel));
        put(root, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16), T.dsteel, -1.2, -1.23, 0.0);
    }

    /* ===== FRIZIONE ===== */

    const packs = [];       /* DCT: { plates:[mesh], xc, n, piston, xp0 } */
    let ppMesh = null;      /* manuale/AMT: piatto di pressione */
    let diaGrp = null;
    let rbGrp = null;
    let forkC = null;
    let amtRod = null;

    if (dct) {

        /* doppia frizione a dischi multipli: cestello comune */

        put(prim, latheX([[0.78, -2.55], [0.78, -1.74]], 48, 0, TAU * 0.55), T.glass);
        put(prim, ring(0.78, 0.1, 0.03), T.dsteel, -2.55);
        put(prim, ring(0.78, 0.5, 0.03), T.dsteel, -1.74);

        const plateS = (rO) => gearGeo(54, (rO * 2) / 54, 0.02, rO - 0.14, 0.5);

        const makePack = (xc, n, rO, rI, hubR, color) => {
            const plates = [];

            for (let i = 0; i < n; i++) {
                const steelPlate = put(prim, plateS(rO), T.steel, xc);
                const fr = put(prim, ring(rO - 0.06, rI, 0.024), i % 2 ? T.fric : color, xc);
                plates.push(steelPlate, fr);
            }

            /* rotolo interno e ragnatela del mozzo */
            put(prim, ring(rI, rI - 0.03, 0.34), T.dsteel, xc);
            put(prim, ring(rI, hubR, 0.03), T.dsteel, xc - 0.16);

            const piston = put(prim, ring(rO - 0.03, rI + 0.02, 0.04), T.aluD, xc + 0.2);

            /* molle di richiamo */
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * TAU;
                const y = Math.cos(a) * (rI + 0.12);
                const z = Math.sin(a) * (rI + 0.12);

                prim.add(spring(new THREE.Vector3(xc + 0.22, y, z), new THREE.Vector3(xc + 0.33, y, z), 0.025, 4, 0.007, T.copper));
            }

            put(prim, ring(rO, rI + 0.02, 0.025), T.dsteel, xc + 0.35);
            return { plates, xc, n, piston, xp0: xc + 0.2 };
        };

        packs.push(makePack(-2.3, 5, 0.74, 0.46, 0.16, T.accent));      /* K1: marce dispari -> albero interno */
        packs.push(makePack(-1.98, 4, 0.62, 0.34, 0.16, T.accent));     /* K2: marce pari -> albero cavo */

        /* mozzi collegati agli alberi */
        put(prim, cylX(0.12, 0.32, 16), T.dsteel, -2.0);
        put(prim, ring(0.34, 0.115, 0.03), T.dsteel, -1.78);
    } else {

        /* volano: superficie di attrito + disco frizione monodisco */

        put(prim, ring(0.72, 0.16, 0.03), T.dsteel, -2.575);

        put(prim, cylX(0.1, 0.18, 16), T.dsteel, -2.48);
        put(prim, ring(0.4, 0.1, 0.014), T.steel, -2.5);
        put(prim, ring(0.72, 0.42, 0.024), T.fric, -2.53);
        put(prim, ring(0.72, 0.42, 0.024), T.fric, -2.47);

        /* molle del disco (smorzatore torsionale) */
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU;
            put(prim, cylX(0.022, 0.1, 8), T.copper, -2.5, Math.cos(a) * 0.3, Math.sin(a) * 0.3);
        }

        /* piatto di pressione */
        ppMesh = put(prim, ring(0.72, 0.4, 0.07), T.steel, -2.4);

        /* membrana a diaframma con dita */
        diaGrp = new THREE.Group();
        prim.add(diaGrp);
        put(diaGrp, latheX([[0.66, -2.34], [0.42, -2.26]], 40), T.dsteel);

        const fingers = [];
        for (let i = 0; i < 18; i++) {
            fingers.push([-2.2, 0, 0, (i / 18) * TAU, 0, 0]);
        }

        const fingerGeo = cached("finger", () => {
            const g = new THREE.BoxGeometry(0.014, 0.25, 0.06);
            g.translate(0, 0.335, 0);
            return g;
        });

        inst(diaGrp, fingerGeo, T.steel, fingers);
        put(diaGrp, ring(0.2, 0.09, 0.025), T.steel, -2.18);
        put(diaGrp, ring(0.66, 0.6, 0.02), T.steel, -2.35);

        /* coperchio della frizione, aperto a finestra */
        put(prim, latheX([[0.82, -2.6], [0.82, -2.32], [0.68, -2.25], [0.3, -2.22]], 48, 0.2, TAU * 0.5), T.accent);
        inst(prim, boltX, T.dark, [0, 1, 2, 3, 4, 5].map((i) => [-2.6, Math.cos(i * TAU / 6) * 0.78, Math.sin(i * TAU / 6) * 0.78]));

        /* cuscinetto reggispinta + guida + forcella */
        put(root, cylX(0.14, 0.58, 20), T.aluD, -1.91, PY, 0);

        rbGrp = new THREE.Group();
        rbGrp.position.set(-2.05, PY, 0);
        root.add(rbGrp);
        put(rbGrp, ring(0.14, 0.12, 0.09), T.steel);
        put(rbGrp, ring(0.17, 0.14, 0.09), T.dsteel);

        forkC = new THREE.Group();
        forkC.position.set(-2.05, PY - 0.7, 0);
        root.add(forkC);
        [-1, 1].forEach((sd) => {
            forkC.add(bar(new THREE.Vector3(0, 0, sd * 0.02), new THREE.Vector3(0, 0.7, sd * 0.1), 0.022, T.accent));
            put(forkC, new THREE.BoxGeometry(0.06, 0.06, 0.04), T.dsteel, 0, 0.7, sd * 0.1);
        });
        put(forkC, new THREE.SphereGeometry(0.05, 12, 10), T.dsteel, 0, 0, 0);
        put(root, cylX(0.03, 0.2, 8), T.steel, -2.05, PY - 0.78, 0).rotation.z = Math.PI / 2;

        /* cilindro slave idraulico */
        put(root, cylX(0.05, 0.3, 14), T.dsteel, -1.75, PY - 0.36, 0.14);
        put(root, cylX(0.02, 0.2, 8), T.steel, -1.9, PY - 0.36, 0.14);

        /* tubazione idraulica dal pedale (manuale) o dall'attuatore (AMT) */
        root.add(pipe([[-1.62, PY - 0.36, 0.14], [-1.7, PY - 0.5, 1.05], [-2.3, PY - 0.2, 1.35], [-2.7, PY + 0.3, 1.45]], 0.028, T.rubber));
    }

    /* ===== MODULO ELETTRICO (ibrido) ===== */

    if (hybrid) {
        const ex = -2.35;

        /* statore con avvolgimenti e alette */
        put(root, ring(1.12, 0.98, 0.32), T.orange, ex, PY, 0);
        for (let i = 0; i < 6; i++) {
            put(root, ring(1.16, 1.1, 0.014), T.orange, ex - 0.14 + i * 0.056, PY, 0);
        }

        const coil = cached("coil", () => {
            const g = new THREE.TorusGeometry(1.0, 0.04, 8, 48);
            g.rotateY(Math.PI / 2);
            return g;
        });

        put(root, coil, T.copper, ex - 0.18, PY, 0).scale.set(1, 1, 1);
        put(root, coil, T.copper, ex + 0.18, PY, 0);

        /* rotore con magneti permanenti */
        put(prim, ring(0.94, 0.86, 0.3), T.dsteel, ex);
        put(prim, ring(0.94, 0.25, 0.03), T.dsteel, -2.58);

        const mags = [];
        for (let i = 0; i < 20; i++) {
            const a = (i / 20) * TAU;
            mags.push([ex, Math.cos(a) * 0.95, Math.sin(a) * 0.95, a, 0, 0]);
        }

        const magGeo = cached("mag", () => new THREE.BoxGeometry(0.26, 0.05, 0.1));
        inst(prim, magGeo, T.dark, mags);

        /* cavi ad alta tensione e scatola di giunzione */
        put(root, new THREE.BoxGeometry(0.4, 0.16, 0.3), T.orange, ex, PY + 1.3, 0.35);
        root.add(pipe([[ex, PY + 1.1, 0.2], [ex, PY + 1.25, 0.3]], 0.04, T.orange));
        root.add(pipe([[ex + 0.2, PY + 1.3, 0.35], [-1.9, PY + 1.4, 0.5], [-1.2, PY + 1.15, 0.5], [-0.9, 0.95, 0.4]], 0.045, T.orange));
        root.add(pipe([[ex + 0.2, PY + 1.3, 0.28], [-1.9, PY + 1.35, 0.3], [-1.3, PY + 1.1, 0.35], [-0.9, 0.93, 0.3]], 0.045, T.orange));
    }

    /* ===== ATTUATORI (DCT: mecatronica, AMT: elettro-idraulico, manuale: leva) ===== */

    let lever = null;
    const topY = CY + HH + 0.05;

    if (dct) {
        put(root, new THREE.BoxGeometry(1.2, 0.14, 0.6), T.dark, -0.1, topY + 0.07, 0);
        put(root, new THREE.BoxGeometry(1.1, 0.06, 0.5), T.aluD, -0.1, topY + 0.17, 0);

        const sol = [];
        for (let i = 0; i < 8; i++) {
            sol.push([-0.55 + i * 0.15, topY + 0.27, i % 2 ? 0.12 : -0.12]);
        }

        inst(root, cylY(0.045, 0.14), T.accent, sol);
        put(root, new THREE.BoxGeometry(0.2, 0.1, 0.25), T.orange, 0.5, topY + 0.28, 0);
        root.add(pipe([[-0.7, topY + 0.14, 0.2], [-1.2, topY + 0.3, 0.25], [-1.8, PY + 0.95, 0.2], [-2.0, PY + 0.8, 0.1]], 0.03, T.rubber));
        root.add(pipe([[-0.7, topY + 0.14, -0.2], [-1.2, topY + 0.3, -0.25], [-1.9, PY + 1.0, -0.2], [-2.1, PY + 0.8, -0.12]], 0.03, T.rubber));
    } else if (trans === "amt") {
        put(root, new THREE.CylinderGeometry(0.15, 0.15, 0.45, 20), T.accent, 0.1, topY + 0.3, 0.3).rotation.z = 0;
        put(root, new THREE.BoxGeometry(0.5, 0.18, 0.5), T.dark, 0.1, topY + 0.09, 0);
        put(root, new THREE.SphereGeometry(0.16, 16, 12), T.alu, -0.4, topY + 0.3, 0.2);
        put(root, cylZ(0.07, 0.4, 14), T.dsteel, 0.5, topY + 0.1, 0.0);

        amtRod = put(root, cylX(0.035, 0.9, 10), T.steel, 0.0, topY + 0.1, -0.35);
        root.add(pipe([[-0.4, topY + 0.15, 0.2], [-1.0, topY + 0.35, 0.3], [-1.7, PY + 0.95, 0.25], [-2.0, PY + 0.8, 0.12]], 0.03, T.rubber));
    } else {
        lever = new THREE.Group();
        lever.position.set(0.2, topY + 0.04, 0);
        root.add(lever);
        put(root, latheZ([[0.2, 0], [0.16, 0.06], [0.08, 0.1]], 24).rotateX(-Math.PI / 2), T.rubber, 0.2, topY, 0);
        put(lever, cylY(0.02, 0.9), T.steel, 0, 0.45, 0);
        put(lever, new THREE.SphereGeometry(0.06, 16, 12), T.dark, 0, 0.92, 0);
    }

    /* ===== DIFFERENZIALE ===== */

    const zr = -0.21;       /* posizione Z della corona */
    const diffH = new THREE.Group();

    diffH.position.set(XD, SY, 0);
    root.add(diffH);

    /* carcassa del differenziale e ponte di raccordo */
    put(diffH, cylZ(0.78, 1.1, 40), T.glass);
    put(diffH, ring(0.78, 0.13, 0.06, true), T.alu, 0, 0, 0.58);
    put(diffH, ring(0.78, 0.13, 0.06, true), T.alu, 0, 0, -0.58);
    put(root, new THREE.BoxGeometry(XD - X1, 1.56, 1.1), T.glass, (X1 + XD) / 2, SY, 0);

    {
        const list = [];
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * TAU;
            list.push([Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.62]);
            list.push([Math.cos(a) * 0.72, Math.sin(a) * 0.72, -0.62]);
        }
        inst(diffH, boltZ, T.dark, list);
    }

    /* carrier + corona (ruotano insieme) */
    const carrier = new THREE.Group();
    carrier.position.set(XD, SY, 0);
    root.add(carrier);

    put(carrier, new THREE.SphereGeometry(0.37, 28, 20), T.glassA);
    put(carrier, ring(0.52, 0.3, 0.07, true), T.dsteel, 0, 0, zr);
    put(carrier, ring(0.32, 0.16, 0.05, true), T.alu, 0, 0, zr + 0.14);

    {
        const geos = [];
        const n = 40;

        for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU;
            const b = new THREE.BoxGeometry(0.11, 0.032, 0.05);

            b.translate(0.47, 0, zr + 0.06);
            b.rotateZ(a);
            geos.push(b);
        }

        put(carrier, mergeGeometries(geos), T.steel);
    }

    /* flange del carrier e perno dei satelliti */
    put(carrier, cylX(0.035, 0.5, 10), T.steel, 0, 0, 0);
    put(carrier, ring(0.36, 0.3, 0.03, true), T.alu, 0, 0, 0.0);

    /* autobloccante: pacco dischi alternati su entrambi i lati */
    [-1, 1].forEach((sd) => {
        for (let i = 0; i < 4; i++) {
            put(carrier, ring(i % 2 ? 0.29 : 0.31, i % 2 ? 0.14 : 0.16, 0.012, true), i % 2 ? T.fric : T.steel, 0, 0, sd * (0.245 + i * 0.016));
        }
    });

    /* satelliti conici */
    const bevel = (rotFn) => cached("bevel" + rotFn, () => {
        const parts = [];
        const cone = new THREE.CylinderGeometry(0.045, 0.15, 0.14, 18, 1);

        parts.push(cone);

        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * TAU;
            const t = new THREE.BoxGeometry(0.03, 0.14, 0.03);

            t.translate(Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11);
            parts.push(t);
        }

        const g = mergeGeometries(parts);

        if (rotFn === "px") g.rotateZ(Math.PI / 2);
        if (rotFn === "nx") g.rotateZ(-Math.PI / 2);
        if (rotFn === "pz") g.rotateX(-Math.PI / 2);
        if (rotFn === "nz") g.rotateX(Math.PI / 2);

        return g;
    });

    const planets = [];

    [["px", 1], ["nx", -1]].forEach(([k, sd]) => {
        const pg = new THREE.Group();

        pg.position.set(sd * 0.19, 0, 0);
        carrier.add(pg);
        put(pg, bevel(k), T.bronze);
        planets.push({ g: pg, s: sd });
    });

    /* ===== SEMIASSI CON GIUNTI OMOCINETICI E CUFFIE ===== */

    const axles = [];
    const bootGeo = cached("boot", () => {
        const pts = [];
        const n = 14;

        for (let i = 0; i <= n; i++) {
            const a = 1.32 + (i / n) * 0.86;
            const base = 0.24 - (i / n) * 0.05;

            pts.push([base + (i % 2 ? 0.07 : 0), a]);
        }

        return latheZ(pts, 24);
    });

    [-1, 1].forEach((sd) => {
        const ax = new THREE.Group();

        ax.position.set(XD, SY, 0);
        root.add(ax);

        /* planetario conico */
        const sg = put(ax, bevel(sd > 0 ? "pz" : "nz"), T.bronze, 0, 0, sd * 0.19);
        void sg;

        /* albero + giunto interno (tripode) */
        put(ax, cylZ(0.065, 3.0, 14), T.steel, 0, 0, sd * 1.5);
        put(ax, latheZ([[0.1, 1.0], [0.22, 1.06], [0.255, 1.18], [0.25, 1.3], [0.1, 1.36]], 28), T.dsteel).scale.z = sd;
        put(ax, cylZ(0.06, 0.1, 10), T.steel, 0, 0, sd * 1.1);

        /* cuffia a soffietto */
        put(ax, bootGeo, T.rubber).scale.z = sd;

        /* giunto esterno a sfere */
        put(ax, latheZ([[0.19, 2.2], [0.27, 2.34], [0.29, 2.55], [0.2, 2.72], [0.09, 2.84]], 28), T.dsteel).scale.z = sd;
        inst(ax, cached("cvball", () => new THREE.SphereGeometry(0.03, 8, 6)), T.steel, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * 0.23, Math.sin(i * TAU / 6) * 0.23, sd * 2.5]));

        /* flangia del mozzo ruota */
        put(ax, ring(0.34, 0.07, 0.05, true), T.steel, 0, 0, sd * 2.98);
        inst(ax, boltZ, T.dark, [0, 1, 2, 3, 4].map((i) => [Math.cos(i * TAU / 5) * 0.25, Math.sin(i * TAU / 5) * 0.25, sd * 3.03]));

        axles.push({ g: ax, s: sd });
    });

    /* ===== PIGNONE DI TRASMISSIONE FINALE (sul secondario) ===== */

    put(sec, gearGeo(12, 0.02, 0.14, 0.09, 1), T.steel, XD - 0.47, 0, zr + 0.21 - 0);
    put(sec, cylX(0.09, 0.3, 14), T.steel, XD - 0.62);

    /* cuscinetto posteriore del pignone (in alloggiamento differenziale) */
    put(root, ring(0.2, 0.13, 0.08), T.dsteel, XD - 0.85, SY, 0);
    put(sec, ring(0.13, 0.09, 0.08), T.steel, XD - 0.85, 0, 0);

    /* ===== ANIMAZIONE ===== */

    const SEG = 2.6;                  /* secondi per marcia */
    const cycle = 2 * N - 2;
    const state = { last: null, ap: 0, as: 0, ratio: -zpOf(1) / (ZT - zpOf(1)), ac: 0, q: 0 };
    const gearAt = (k) => {
        const kk = ((k % cycle) + cycle) % cycle;
        return kk < N ? kk + 1 : 2 * N - 1 - kk;
    };

    const W = 7;                      /* velocita' angolare albero motore */
    const lastPhase = {};

    root.userData.update = (t) => {

        let dt = state.last === null ? 0 : t - state.last;

        state.last = t;

        if (dt < 0 || dt > 0.1) {
            dt = 0.016;
        }

        const dap = W * dt;

        state.ap += dap;

        /* marcia corrente e successiva */
        const kf = Math.max(t, 0) / SEG;
        const k = Math.floor(kf);
        const ph = kf - k;
        const gCur = gearAt(k);
        const gNext = gearAt(k + 1);

        /* sincronizzatori */
        const tgt = syn.map(() => 0);

        if (dct) {
            const a = gearInfo[gCur];
            const b = gearInfo[gNext];

            tgt[a.pair] = a.dir * 0.075;

            if (b.pair !== a.pair) {
                tgt[b.pair] = b.dir * 0.075;
            }
        } else if (ph > 0.15 && ph < 0.7) {
            const a = gearInfo[gCur];

            tgt[a.pair] = a.dir * 0.075;
        }

        const f = 1 - Math.exp(-dt * 10);

        syn.forEach((s, i) => {
            s.pos += (tgt[i] - s.pos) * f;
            s.sleeve.position.x = s.x0 + s.pos;
            s.fork.position.x = s.x0 + s.pos;
        });

        /* rotazioni */
        prim.rotation.x = 1.5 * Math.PI + state.ap;

        free.forEach((q) => {
            q.g.rotation.x = q.p0 + q.k * state.ap;
        });

        const gi = gearInfo[gCur];
        const rt = -gi.zp / gi.zs;

        state.ratio += (rt - state.ratio) * (1 - Math.exp(-dt * 3));

        const das = state.ratio * dap;

        state.as += das;
        sec.rotation.x = state.as;

        /* differenziale: riduzione finale, curva lenta (planetari piu' veloci da un lato) */
        const dac = -0.3 * das;
        const delta = 0.18 * Math.sin(t * 0.6);

        state.ac += dac;
        state.q += dac * delta;

        carrier.rotation.z = state.ac;

        axles.forEach((a) => {
            a.g.rotation.z = state.ac + a.s * state.q;
        });

        planets.forEach((pl) => {
            pl.g.rotation.x = pl.s * state.q * 1.0;
        });

        /* frizione */
        if (dct) {
            const b = smooth(0.7, 1.0, ph);
            const odd = gCur % 2 === 1;
            const eOdd = odd ? 1 - b : b;
            const eEven = odd ? b : 1 - b;

            [eOdd, eEven].forEach((e, i) => {
                const pk = packs[i];
                const sp = 0.044 - 0.016 * e;

                pk.plates.forEach((m, j) => {
                    const idx = j >> 1;

                    m.position.x = pk.xc + (idx - (pk.n - 1) / 2) * sp;
                });

                pk.piston.position.x = pk.xp0 - e * 0.05;
            });
        } else {
            const r = smooth(0.55, 0.68, ph) * (1 - smooth(0.88, 1.0, ph));

            ppMesh.position.x = -2.4 + 0.05 * r;
            diaGrp.position.x = -0.03 * r;
            rbGrp.position.x = -2.05 - 0.1 * r;
            forkC.rotation.z = 0.16 * r;

            if (amtRod) {
                amtRod.position.x = 0.1 * r + gi.dir * 0.05;
            }

            if (lever) {
                const s = syn[gi.pair];
                const ang = (s.pos / 0.075) * 0.28;

                lever.rotation.z = -ang;
                lever.rotation.x = (gi.pair - (P - 1) / 2) * 0.14;
            }
        }
    };

    root.userData.update(0);

    return root;

    /* ===== HELPER LOCALI (hoisted) ===== */

    function cylY(r, h) {
        return cached(`cy${r}_${h}`, () => new THREE.CylinderGeometry(r, r, h, 14));
    }
}
