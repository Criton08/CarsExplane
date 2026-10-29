import * as THREE from "three";
import { mat, mesh, bar, spring, pipe, alongX, alongZ, palette } from "./common.js";

import { buildWheel } from "./wheel.js";

/* =========================================================
   SOSPENSIONI (quadrilateri sovrapposti + push-rod + bilanciere)

   Sistema di riferimento: ruota lungo +Z (asse della ruota),
   telaio verso -Z, X = direzione longitudinale dell'auto, Y = alto.
   La cinematica e' piana nel piano (Z, Y): i punti 2D sono [z, y].
   ========================================================= */

const UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ===== PARAMETRI GEOMETRICI ===== */

const PIVOT_LOW = [-2.2, -0.6];     // [z, y] asse di rotazione braccio inferiore
const PIVOT_UP = [-1.9, 0.9];       // [z, y] asse di rotazione braccio superiore
const BALL_LOW0 = [0.5, -0.85];     // rotula inferiore a riposo
const BALL_UP0 = [0.5, 0.85];       // rotula superiore a riposo
const WISH_X = 1.4;                 // semi-apertura dei bracci (x dei due attacchi)
const HUB_LOCAL = [1.1, 0.85];      // [z, y] centro mozzo nel sistema del montante
const ROCK_X = 0.35;                // piano del bilanciere e del push-rod
const ROCK = [-0.9, 1.95];          // [z, y] perno del bilanciere
const ROCK_A = [-0.43, -0.42];      // attacco push-rod (relativo al perno)
const ROCK_B = [-0.15, -0.55];      // attacco ammortizzatore
const ROCK_C = [0.4, 0.1];          // attacco biella barra antirollio
const DAMP_X = 0.75;                // piano dell'ammortizzatore
const DAMP_TOP = [0.75, 1.75, -2.65]; // attacco al telaio dell'ammortizzatore
const PUSH_LOCAL = 0.2;             // quota attacco push-rod sul montante
const TIE_IN = [-0.5, -0.3, -2.3];  // estremo interno del tirante sterzo
const TIE_LOCAL = [-0.5, 0.5, 0.45];// estremo esterno (x, y, z nel montante)
const ARB_AXIS = [-0.55, 1.25];     // [x, y] asse della barra antirollio
const ARB_Z = -1.15;                // z del braccetto della barra
const ARB_R = 0.5;                  // lunghezza del braccetto
const PANEL_Z = -2.85;              // faccia anteriore del pannello monoscocca

/* ===== UTILITY LOCALI ===== */

function cyl(r, h, material, x = 0, y = 0, z = 0, seg = 20) {
    return mesh(new THREE.CylinderGeometry(r, r, h, seg), material, x, y, z);
}

function cylX(r, h, material, x = 0, y = 0, z = 0, seg = 20) {
    return alongX(cyl(r, h, material, x, y, z, seg));
}

function cylZ(r, h, material, x = 0, y = 0, z = 0, seg = 20) {
    return alongZ(cyl(r, h, material, x, y, z, seg));
}

function ball(r, material, x = 0, y = 0, z = 0) {
    return mesh(new THREE.SphereGeometry(r, 16, 12), material, x, y, z);
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
    return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

/* Rotazione piana attorno a X: (y, z) -> (y', z') */

function rot(y, z, th) {
    const c = Math.cos(th);
    const s = Math.sin(th);

    return [y * c - z * s, y * s + z * c];
}

/* Intersezione di due circonferenze, soluzione piu' vicina a near ([z, y]) */

function circleInt(c0, r0, c1, r1, near) {
    const dx = c1[0] - c0[0];
    const dy = c1[1] - c0[1];
    const d = Math.hypot(dx, dy);
    const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, r0 * r0 - a * a));
    const mx = c0[0] + (a * dx) / d;
    const my = c0[1] + (a * dy) / d;
    const p1 = [mx - (h * dy) / d, my + (h * dx) / d];
    const p2 = [mx + (h * dy) / d, my - (h * dx) / d];

    const d1 = Math.hypot(p1[0] - near[0], p1[1] - near[1]);
    const d2 = Math.hypot(p2[0] - near[0], p2[1] - near[1]);

    return d1 <= d2 ? p1 : p2;
}

function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}

/* Texture carbonio (twill semplice) */

function carbonTexture() {
    if (typeof document === "undefined") return null;

    const cv = document.createElement("canvas");
    cv.width = 64;
    cv.height = 64;

    const ctx = cv.getContext("2d");

    ctx.fillStyle = "#101114";
    ctx.fillRect(0, 0, 64, 64);

    for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 8; j++) {
            const on = (i + j) % 2 === 0;
            const gr = on
                ? ctx.createLinearGradient(i * 8, j * 8, i * 8 + 8, j * 8)
                : ctx.createLinearGradient(i * 8, j * 8, i * 8, j * 8 + 8);

            gr.addColorStop(0, "#34373f");
            gr.addColorStop(0.5, "#1b1d22");
            gr.addColorStop(1, "#0c0d10");
            ctx.fillStyle = gr;
            ctx.fillRect(i * 8 + 0.5, j * 8 + 0.5, 7, 7);
        }
    }

    const tex = new THREE.CanvasTexture(cv);

    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    return tex;
}

/* Soffietto / cuffia di protezione (lathe corrugato lungo Y) */

function bellows(h, rBot, rTop, folds, material) {
    const pts = [];
    const n = folds * 4;

    for (let i = 0; i <= n; i++) {
        const t = i / n;
        const wave = (i % 4 === 1 || i % 4 === 2) ? 1 : 0.8;
        const r = (rBot + (rTop - rBot) * t) * wave;

        pts.push(new THREE.Vector2(r, t * h));
    }

    return new THREE.Mesh(new THREE.LatheGeometry(pts, 20), material);
}

/* Tratto filettato (registro molla) */

function threads(h, r, ridges, material) {
    const pts = [new THREE.Vector2(r * 0.9, 0)];

    for (let i = 0; i < ridges; i++) {
        const y0 = (i / ridges) * h;
        const y1 = ((i + 1) / ridges) * h;

        pts.push(new THREE.Vector2(r, y0 + (y1 - y0) * 0.1));
        pts.push(new THREE.Vector2(r * 1.07, y0 + (y1 - y0) * 0.35));
        pts.push(new THREE.Vector2(r * 1.07, y0 + (y1 - y0) * 0.65));
        pts.push(new THREE.Vector2(r, y0 + (y1 - y0) * 0.9));
    }

    pts.push(new THREE.Vector2(r * 0.9, h));

    return new THREE.Mesh(new THREE.LatheGeometry(pts, 24), material);
}

/* Piastra estrusa nel piano (z, y), spessore lungo X, centrata su x = 0 */

function plateYZ(points, thick, holes, material, bevel = 0.015) {
    const shape = new THREE.Shape();

    points.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)));
    shape.closePath();

    (holes || []).forEach(([z, y, r]) => {
        const h = new THREE.Path();

        h.absarc(z, y, r, 0, Math.PI * 2, true);
        shape.holes.push(h);
    });

    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: thick,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 1,
        curveSegments: 14
    });

    geo.rotateY(-Math.PI / 2);
    geo.translate(thick / 2, 0, 0);

    return new THREE.Mesh(geo, material);
}

/* Biella con snodi sferici alle estremita' (lunghezza variabile) */

function makeLink(r, bodyMat, endMat, endR, sleeveMat) {
    const group = new THREE.Group();
    const geo = new THREE.CylinderGeometry(r, r, 1, 14);

    geo.translate(0, 0.5, 0);

    const body = new THREE.Mesh(geo, bodyMat);
    const e0 = ball(endR, endMat);
    const e1 = ball(endR, endMat);

    group.add(body, e0, e1);

    let sleeve = null;

    if (sleeveMat) {
        sleeve = cyl(r * 1.75, 0.3, sleeveMat);
        group.add(sleeve);
    }

    return { group, body, e1, sleeve };
}

const _d = new THREE.Vector3();

function setLink(l, a, b) {
    _d.subVectors(b, a);

    const len = Math.max(_d.length(), 1e-4);

    l.group.position.copy(a);
    l.group.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / len));
    l.body.scale.y = len;
    l.e1.position.y = len;

    if (l.sleeve) l.sleeve.position.y = len * 0.5;
}

/* =========================================================
   COSTRUZIONE
   ========================================================= */

export function buildSuspension(p) {

    const c = palette(p);
    const g = new THREE.Group();

    /* ===== MATERIALI ===== */

    const tex = carbonTexture();

    const M = {
        alu: c.alu,
        dark: c.dark,
        steel: c.steel,
        accent: c.accent,
        rubber: mat(0x15161a, 0.1, 0.9, { side: THREE.DoubleSide }),
        carbon: mat(tex ? 0xffffff : 0x1c1e23, 0.3, 0.38, tex ? { map: tex } : {}),
        gold: mat(0xb48a2c, 0.75, 0.32),
        chrome: mat(0xe3e6eb, 0.95, 0.14),
        bolt: mat(0x777b84, 0.85, 0.3),
        disc: mat(0x9b9fa7, 0.85, 0.38, { side: THREE.DoubleSide }),
        hose: mat(0x2a2c33, 0.5, 0.5)
    };

    /* ===== CINEMATICA A RIPOSO ===== */

    const lenLow = Math.hypot(BALL_LOW0[0] - PIVOT_LOW[0], BALL_LOW0[1] - PIVOT_LOW[1]);
    const lenUp = Math.hypot(BALL_UP0[0] - PIVOT_UP[0], BALL_UP0[1] - PIVOT_UP[1]);
    const lenUpright = BALL_UP0[1] - BALL_LOW0[1];

    const angLow0 = Math.atan2(BALL_LOW0[1] - PIVOT_LOW[1], BALL_LOW0[0] - PIVOT_LOW[0]);
    const angUp0 = Math.atan2(BALL_UP0[1] - PIVOT_UP[1], BALL_UP0[0] - PIVOT_UP[0]);

    const pushQ0 = [BALL_LOW0[0], BALL_LOW0[1] + PUSH_LOCAL];
    const rockA0 = [ROCK[0] + ROCK_A[0], ROCK[1] + ROCK_A[1]];
    const rockB0 = [ROCK[0] + ROCK_B[0], ROCK[1] + ROCK_B[1]];
    const rockC0 = [ROCK[0] + ROCK_C[0], ROCK[1] + ROCK_C[1]];

    const rockAR = Math.hypot(ROCK_A[0], ROCK_A[1]);
    const rockAng0 = Math.atan2(ROCK_A[1], ROCK_A[0]);
    const pushLen = Math.hypot(rockA0[0] - pushQ0[0], rockA0[1] - pushQ0[1]);

    /* Lunghezza biella barra antirollio (a riposo, braccetto a 0 rad) */

    const arbTip0 = [ARB_AXIS[0] + ARB_R, ARB_AXIS[1], ARB_Z];
    const dropLen = Math.hypot(
        arbTip0[0] - ROCK_X,
        arbTip0[1] - rockC0[1],
        arbTip0[2] - rockC0[0]
    );

    function kin(h) {

        /* Braccio inferiore: angolo imposto dalla corsa h */

        const sinL = Math.max(-1, Math.min(1, (BALL_LOW0[1] + h - PIVOT_LOW[1]) / lenLow));
        const angL = Math.asin(sinL);
        const low = [PIVOT_LOW[0] + lenLow * Math.cos(angL), PIVOT_LOW[1] + lenLow * sinL];

        /* Rotula superiore: intersezione braccio superiore / montante */

        const up = circleInt(PIVOT_UP, lenUp, low, lenUpright, BALL_UP0);
        const angU = Math.atan2(up[1] - PIVOT_UP[1], up[0] - PIVOT_UP[0]);
        const thUp = Math.PI / 2 - Math.atan2(up[1] - low[1], up[0] - low[0]);

        /* Push-rod e bilanciere */

        const [qy, qz] = rot(PUSH_LOCAL, 0, thUp);
        const q = [low[0] + qz, low[1] + qy];
        const a = circleInt(ROCK, rockAR, q, pushLen, rockA0);
        const thRock = rockAng0 - Math.atan2(a[1] - ROCK[1], a[0] - ROCK[0]);

        return {
            low, up, q, a,
            thLow: angLow0 - angL,
            thUpArm: angUp0 - angU,
            thUpright: thUp,
            thRock
        };
    }

    /* =====================================================
       TELAIO: pannello monoscocca, sottotelaio, tubolari
       ===================================================== */

    const frame = new THREE.Group();

    g.add(frame);

    /* Pannello in carbonio con alleggerimenti */

    const panel = new THREE.Shape();

    panel.moveTo(-2.4, -1.3);
    panel.lineTo(2.4, -1.3);
    panel.lineTo(2.4, 2.5);
    panel.lineTo(-2.4, 2.5);
    panel.closePath();

    [[-1.6, 0.2, 0.34], [1.6, 0.2, 0.34], [-1.6, 1.5, 0.3], [1.9, 1.5, 0.24], [0, -0.6, 0.38], [0, 2.0, 0.2]]
        .forEach(([x, y, r]) => {
            const hole = new THREE.Path();

            hole.absarc(x, y, r, 0, Math.PI * 2, true);
            panel.holes.push(hole);
        });

    const panelMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(panel, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, curveSegments: 20 }),
        M.carbon
    );

    panelMesh.position.z = PANEL_Z - 0.14;
    frame.add(panelMesh);

    /* Sottotelaio inferiore (piastra in carbonio con fori) */

    const sub = new THREE.Shape();

    sub.moveTo(-1.95, -3.0);
    sub.lineTo(1.95, -3.0);
    sub.lineTo(1.75, -1.7);
    sub.lineTo(-1.75, -1.7);
    sub.closePath();

    [[-1.1, -2.4], [1.1, -2.4], [0, -2.3]].forEach(([x, z]) => {
        const hole = new THREE.Path();

        hole.absarc(x, z, 0.28, 0, Math.PI * 2, true);
        sub.holes.push(hole);
    });

    const subGeo = new THREE.ExtrudeGeometry(sub, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 16 });

    subGeo.rotateX(Math.PI / 2);

    const subMesh = new THREE.Mesh(subGeo, M.carbon);

    subMesh.position.y = -0.98;
    frame.add(subMesh);

    /* Attacchi dei bracci: forcelle, bulloni e tubolari */

    [[PIVOT_LOW, 0.25], [PIVOT_UP, 0.25]].forEach(([pv]) => {

        const [pz, py] = pv;

        [-1, 1].forEach((s) => {

            const x = s * WISH_X;

            /* Forcella (due orecchie) e perno */

            [-1, 1].forEach((e) => frame.add(box(0.06, 0.46, 0.52, M.alu, x + e * 0.2, py, pz)));

            frame.add(cylX(0.05, 0.6, M.bolt, x, py, pz, 12));
            frame.add(cylX(0.09, 0.05, M.steel, x + 0.31, py, pz, 6));
            frame.add(cylX(0.09, 0.05, M.steel, x - 0.31, py, pz, 6));

            /* Tubolari di triangolazione verso il pannello */

            frame.add(bar(V(x + 0.2, py + 0.15, pz), V(x + s * 0.55, py + 0.35, PANEL_Z), 0.05, M.dark));
            frame.add(bar(V(x - 0.2, py - 0.15, pz), V(x - s * 0.35, py - 0.3, PANEL_Z), 0.05, M.dark));
        });

        /* Traversa tra i due attacchi */

        frame.add(bar(V(-WISH_X, py, pz - 0.3), V(WISH_X, py, pz - 0.3), 0.06, M.dark));
        frame.add(bar(V(-WISH_X, py, pz - 0.3), V(-WISH_X, py, pz), 0.05, M.dark));
        frame.add(bar(V(WISH_X, py, pz - 0.3), V(WISH_X, py, pz), 0.05, M.dark));
    });

    /* Torre di supporto del bilanciere */

    [-1, 1].forEach((s) => {

        const x = ROCK_X + s * 0.26;

        frame.add(bar(V(x, ROCK[1], ROCK[0]), V(x + s * 0.2, 2.4, PANEL_Z), 0.05, M.alu));
        frame.add(bar(V(x, ROCK[1], ROCK[0]), V(x + s * 0.3, 1.95, PANEL_Z), 0.05, M.alu));
        frame.add(cylX(0.1, 0.06, M.alu, x, ROCK[1], ROCK[0], 18));
    });

    frame.add(bar(V(ROCK_X - 0.26, ROCK[1] + 0.1, ROCK[0]), V(ROCK_X + 0.26, ROCK[1] + 0.1, ROCK[0]), 0.035, M.dark));

    /* Perno del bilanciere */

    frame.add(cylX(0.055, 0.85, M.bolt, ROCK_X, ROCK[1], ROCK[0], 12));

    /* Attacco superiore dell'ammortizzatore */

    [-1, 1].forEach((e) => frame.add(box(0.05, 0.34, 0.36, M.alu, DAMP_TOP[0] + e * 0.14, DAMP_TOP[1], DAMP_TOP[2])));
    frame.add(box(0.4, 0.3, PANEL_Z + 0.02 - DAMP_TOP[2] + 0.25, M.alu, DAMP_TOP[0], DAMP_TOP[1], (DAMP_TOP[2] + PANEL_Z) / 2 - 0.1));
    frame.add(cylX(0.045, 0.4, M.bolt, DAMP_TOP[0], DAMP_TOP[1], DAMP_TOP[2], 12));

    /* Cremagliera dello sterzo con cuffia di protezione */

    const rackX = TIE_IN[0];
    const rackY = TIE_IN[1];

    frame.add(cylZ(0.16, 1.6, M.alu, rackX, rackY, PANEL_Z - 0.9, 24));

    const rackBoot = bellows(0.5, 0.2, 0.09, 5, M.rubber);

    rackBoot.rotation.x = Math.PI / 2;
    rackBoot.position.set(rackX, rackY, PANEL_Z - 0.01);
    frame.add(rackBoot);
    frame.add(cylZ(0.05, 0.3, M.chrome, rackX, rackY, TIE_IN[2] - 0.12, 12));

    [-1, 1].forEach((e) => frame.add(box(0.05, 0.3, 0.34, M.alu, rackX + e * 0.18, rackY, PANEL_Z - 0.32)));

    /* Cuscinetti della barra antirollio */

    const arbBearingZ = [PANEL_Z + 0.2, PANEL_Z - 1.2];

    arbBearingZ.forEach((z) => {
        frame.add(cylZ(0.12, 0.22, M.alu, ARB_AXIS[0], ARB_AXIS[1], z, 20));
        frame.add(cylZ(0.095, 0.26, M.rubber, ARB_AXIS[0], ARB_AXIS[1], z, 20));
    });

    frame.add(box(0.16, 0.3, 0.4, M.alu, ARB_AXIS[0], ARB_AXIS[1] + 0.08, PANEL_Z + 0.2));

    /* =====================================================
       BRACCI OSCILLANTI (ognuno e' un Group con il suo perno)
       ===================================================== */

    function buildWishbone(pivot, ball0, legR) {

        const arm = new THREE.Group();
        const dz = ball0[0] - pivot[0];
        const dy = ball0[1] - pivot[1];

        arm.position.set(0, pivot[1], pivot[0]);

        const outer = V(0, dy, dz);

        [-1, 1].forEach((s) => {

            const inner = V(s * WISH_X, 0, 0);

            arm.add(bar(inner, outer, legR, M.accent));

            /* Registro (tendicatena) filettato lungo il braccio */

            arm.add(bar(inner.clone().lerp(outer, 0.7), inner.clone().lerp(outer, 0.8), legR * 1.45, M.steel));
            arm.add(bar(inner.clone().lerp(outer, 0.2), inner.clone().lerp(outer, 0.28), legR * 1.3, M.alu));

            /* Boccola in gomma con anima in acciaio */

            arm.add(cylX(legR * 1.5, 0.32, M.rubber, inner.x, inner.y, inner.z, 20));
            arm.add(cylX(0.065, 0.46, M.steel, inner.x, inner.y, inner.z, 14));

            /* Rotule: snodo sferico sulla gamba */

            arm.add(ball(legR * 1.5, M.steel, inner.x * 0.55 + outer.x * 0.45, dy * 0.45, dz * 0.45));
        });

        /* Traversa di irrigidimento */

        const pl = V(-WISH_X, 0, 0).lerp(outer, 0.45);
        const pr = V(WISH_X, 0, 0).lerp(outer, 0.45);

        arm.add(bar(pl, pr, legR * 0.7, M.accent));

        /* Rotula sferica all'estremo esterno */

        arm.add(ball(0.18, M.steel, outer.x, outer.y, outer.z));
        arm.add(cyl(0.1, 0.34, M.alu, outer.x, outer.y, outer.z, 16));

        return arm;
    }

    const lowerArm = buildWishbone(PIVOT_LOW, BALL_LOW0, 0.115);
    const upperArm = buildWishbone(PIVOT_UP, BALL_UP0, 0.095);

    g.add(lowerArm, upperArm);

    /* =====================================================
       MONTANTE (upright) con mozzo, disco e pinza
       ===================================================== */

    const upright = new THREE.Group();

    g.add(upright);

    /* Corpo fuso in alluminio */

    const uprightBody = plateYZ(
        [[-0.2, -0.15], [0.18, -0.2], [0.62, 0.45], [0.62, 1.25], [0.18, 1.9], [-0.2, 1.85], [0.12, 1.2], [0.12, 0.5]],
        0.3,
        [[0.4, 0.85, 0.09]],
        M.alu,
        0.03
    );

    upright.add(uprightBody);

    /* Alloggiamenti rotule con cuffie */

    upright.add(cyl(0.2, 0.3, M.alu, 0, 0.12, 0, 20));
    upright.add(cyl(0.2, 0.3, M.alu, 0, lenUpright - 0.12, 0, 20));

    const bootLow = bellows(0.26, 0.24, 0.13, 3, M.rubber);

    bootLow.position.set(0, 0.2, 0);
    upright.add(bootLow);

    const bootUp = bellows(0.26, 0.24, 0.13, 3, M.rubber);

    bootUp.rotation.x = Math.PI;
    bootUp.position.set(0, lenUpright - 0.2, 0);
    upright.add(bootUp);

    /* Staffa del push-rod */

    upright.add(bar(V(0, 0.1, 0), V(ROCK_X, PUSH_LOCAL, 0), 0.07, M.alu));
    upright.add(cylZ(0.08, 0.2, M.alu, ROCK_X, PUSH_LOCAL, 0, 14));

    /* Braccetto sterzo */

    upright.add(bar(V(0, 0.45, 0.3), V(TIE_LOCAL[0], TIE_LOCAL[1], TIE_LOCAL[2]), 0.06, M.alu));
    upright.add(ball(0.09, M.steel, TIE_LOCAL[0], TIE_LOCAL[1], TIE_LOCAL[2]));

    /* Portamozzo statico */

    const hub = new THREE.Group();

    hub.position.set(0, HUB_LOCAL[1], HUB_LOCAL[0]);
    upright.add(hub);

    hub.add(cylZ(0.3, 0.22, M.alu, 0, 0, -0.52, 28));
    hub.add(cylZ(0.38, 0.05, M.steel, 0, 0, -0.62, 28));

    /* Pinza freno (statica) a cavallo del disco, ancorata al montante */

    const calSector = (r0, r1, a0, a1, z0, z1) => {
        const s = new THREE.Shape();

        s.absarc(0, 0, r1, a0, a1, false);
        s.absarc(0, 0, r0, a1, a0, true);
        s.closePath();

        const geo = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 12 });

        geo.translate(0, 0, z0);

        return new THREE.Mesh(geo, M.accent);
    };

    const a0 = -0.35;
    const a1 = 0.85;

    hub.add(calSector(0.62, 1.0, a0, a1, -0.58, -0.4));
    hub.add(calSector(0.62, 1.0, a0, a1, -0.28, -0.1));
    hub.add(calSector(0.93, 1.04, a0, a1, -0.58, -0.1));

    for (let i = 0; i < 3; i++) {
        const a = a0 + 0.2 + i * 0.4;

        hub.add(cylZ(0.06, 0.1, M.dark, Math.cos(a) * 0.82, Math.sin(a) * 0.82, -0.09, 14));
        hub.add(cylZ(0.05, 0.1, M.dark, Math.cos(a) * 0.82, Math.sin(a) * 0.82, -0.59, 14));
    }

    hub.add(cyl(0.025, 0.12, M.chrome, Math.cos(a1 - 0.1) * 1.0, Math.sin(a1 - 0.1) * 1.0 + 0.04, -0.3, 8));

    /* Staffa della pinza fino al montante */

    hub.add(bar(V(0.85, 0.3, -0.52), V(0.2, 0.05, -0.55), 0.07, M.alu));
    hub.add(bar(V(0.85, 0.3, -0.52), V(0.2, 0.7, -0.55), 0.07, M.alu));

    /* Flessibile del freno */

    upright.add(pipe([
        [0.85 , HUB_LOCAL[1] + 0.35, HUB_LOCAL[0] - 0.55],
        [0.7, HUB_LOCAL[1] + 0.9, HUB_LOCAL[0] - 0.7],
        [0.35, 1.6, 0.35],
        [0.15, 1.75, 0.15]
    ], 0.02, M.hose));

    /* Gruppo rotante: ruota + disco + flangia */

    const spin = new THREE.Group();

    hub.add(spin);

    const wheel = buildWheel(p, 1.5);

    spin.add(wheel);

    const discProfile = [
        new THREE.Vector2(0.58, -0.05),
        new THREE.Vector2(0.9, -0.05),
        new THREE.Vector2(0.9, 0.05),
        new THREE.Vector2(0.58, 0.05),
        new THREE.Vector2(0.58, -0.05)
    ];

    const disc = alongZ(new THREE.Mesh(new THREE.LatheGeometry(discProfile, 72), M.disc));

    disc.position.z = -0.34;
    spin.add(disc);

    /* Campana del disco e flangia con prigionieri */

    spin.add(cylZ(0.56, 0.26, M.dark, 0, 0, -0.23, 40));
    spin.add(cylZ(0.3, 0.18, M.steel, 0, 0, -0.02, 28));

    for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;

        spin.add(cylZ(0.035, 0.22, M.chrome, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.02, 8));
    }

    /* Foratura del disco (istanze) */

    const holeCount = 40;
    const holes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.115, 8), M.hose, holeCount * 2);
    const dummy = new THREE.Object3D();

    dummy.rotation.x = Math.PI / 2;

    for (let ring = 0; ring < 2; ring++) {
        for (let i = 0; i < holeCount; i++) {
            const a = (i / holeCount) * Math.PI * 2 + ring * 0.08;
            const r = ring === 0 ? 0.68 : 0.8;

            dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, -0.34);
            dummy.updateMatrix();
            holes.setMatrixAt(ring * holeCount + i, dummy.matrix);
        }
    }

    spin.add(holes);

    /* =====================================================
       BILANCIERE (rocker), PUSH-ROD E TIRANTE STERZO
       ===================================================== */

    const rocker = new THREE.Group();

    rocker.position.set(ROCK_X, ROCK[1], ROCK[0]);
    g.add(rocker);

    const rockPts = [[ROCK_B[0], ROCK_B[1]], [ROCK_C[0], ROCK_C[1]], [-0.05, 0.18], [ROCK_A[0], ROCK_A[1]]];

    [-1, 1].forEach((s) => {
        const pl = plateYZ(rockPts, 0.05, [[0, 0, 0.075]], M.alu, 0.012);

        pl.position.x = s * 0.1;
        rocker.add(pl);
    });

    [[0, 0, 0.13], [ROCK_A[0], ROCK_A[1], 0.1], [ROCK_B[0], ROCK_B[1], 0.1], [ROCK_C[0], ROCK_C[1], 0.1]].forEach(([z, y, r]) => {
        rocker.add(cylX(r, 0.26, M.steel, 0, y, z, 20));
        rocker.add(cylX(r * 0.45, 0.4, M.dark, 0, y, z, 12));
    });

    /* Linguetta per l'ammortizzatore */

    rocker.add(bar(V(0.1, ROCK_B[1], ROCK_B[0]), V(DAMP_X - ROCK_X, ROCK_B[1], ROCK_B[0]), 0.055, M.steel));
    rocker.add(cylX(0.1, 0.05, M.alu, DAMP_X - ROCK_X - 0.13, ROCK_B[1], ROCK_B[0], 16));

    /* Biellismi */

    const pushrod = makeLink(0.07, M.steel, M.chrome, 0.12, M.alu);
    const tieRod = makeLink(0.055, M.steel, M.chrome, 0.1, M.alu);
    const dropLink = makeLink(0.045, M.alu, M.chrome, 0.085, M.accent);

    g.add(pushrod.group, tieRod.group, dropLink.group);

    /* =====================================================
       AMMORTIZZATORE con serbatoio separato e molla
       ===================================================== */

    const damper = new THREE.Group();

    g.add(damper);

    const BODY_H = 0.8;
    const SEAT_LOW = 0.38;
    const SEAT_TOP_OFF = 0.2;

    const damperBody = new THREE.Group();

    damper.add(damperBody);

    damperBody.add(cyl(0.16, BODY_H, M.gold, 0, BODY_H / 2, 0, 28));
    damperBody.add(cyl(0.18, 0.06, M.dark, 0, 0.03, 0, 28));
    damperBody.add(ball(0.1, M.chrome, 0, 0, 0));

    const thread = threads(0.34, 0.172, 9, M.alu);

    thread.position.y = 0.1;
    damperBody.add(thread);

    /* Registro molla (ghiera) e seggio inferiore */

    damperBody.add(cyl(0.2, 0.07, M.accent, 0, SEAT_LOW - 0.04, 0, 28));
    damperBody.add(cyl(0.27, 0.025, M.steel, 0, SEAT_LOW, 0, 28));

    /* Testa del corpo con regolatore */

    damperBody.add(cyl(0.12, 0.08, M.dark, 0, BODY_H + 0.04, 0, 20));

    /* Serbatoio piggyback con flessibile */

    const reservoir = new THREE.Group();

    reservoir.position.set(0.38, 0.2, 0);
    damperBody.add(reservoir);

    reservoir.add(cyl(0.1, 0.5, M.gold, 0, 0.25, 0, 22));
    reservoir.add(cyl(0.105, 0.04, M.dark, 0, 0.5, 0, 22));
    reservoir.add(cyl(0.07, 0.07, M.accent, 0, 0.56, 0, 16));
    reservoir.add(cyl(0.02, 0.1, M.chrome, 0, 0.62, 0, 8));
    reservoir.add(cyl(0.12, 0.06, M.steel, 0, 0.03, 0, 16));

    damperBody.add(pipe([
        [0.24, 0.55, 0], [0.3, 0.38, 0], [0.35, 0.1, 0]
    ], 0.028, M.hose));

    damperBody.add(bar(V(0.16, 0.6, 0), V(0.24, 0.55, 0), 0.04, M.steel));

    /* Stelo cromato e cuffia di protezione */

    const rodGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 16);

    rodGeo.translate(0, 0.5, 0);

    const rod = new THREE.Mesh(rodGeo, M.chrome);

    damper.add(rod);

    const dustBoot = bellows(1, 0.11, 0.11, 6, M.rubber);
    const bootBase = BODY_H + 0.08;

    damper.add(dustBoot);

    /* Molla (generata una volta, poi scalata lungo il proprio asse) */

    const springNat = 1.22;
    const coil = spring(V(0, 0, 0), V(0, springNat, 0), 0.27, 7, 0.046, M.accent);

    damper.add(coil);

    const seatTop = new THREE.Group();

    damper.add(seatTop);
    seatTop.add(cyl(0.3, 0.035, M.steel, 0, 0, 0, 28));
    seatTop.add(cyl(0.1, 0.09, M.alu, 0, 0.06, 0, 20));

    const eye = new THREE.Group();

    damper.add(eye);
    eye.add(ball(0.12, M.chrome));
    eye.add(cylX(0.075, 0.22, M.alu, 0, 0, 0, 16));

    /* =====================================================
       BARRA ANTIROLLIO (torsione a segmenti) e braccetto
       ===================================================== */

    const arb = new THREE.Group();

    g.add(arb);

    const lever = new THREE.Group();

    lever.position.set(ARB_AXIS[0], ARB_AXIS[1], ARB_Z);
    arb.add(lever);

    lever.add(cylZ(0.13, 0.14, M.alu, 0, 0, 0, 20));
    lever.add(bar(V(0, 0, 0), V(ARB_R, 0, 0), 0.065, M.alu));
    lever.add(cylZ(0.1, 0.12, M.steel, ARB_R, 0, 0, 18));

    const segments = 9;
    const arbStart = ARB_Z - 0.1;
    const arbEnd = -5.2;
    const segLen = (arbStart - arbEnd) / segments;
    const arbSegs = [];

    for (let i = 0; i < segments; i++) {

        const seg = new THREE.Group();

        seg.position.set(ARB_AXIS[0], ARB_AXIS[1], arbStart - segLen * (i + 0.5));
        arb.add(seg);

        seg.add(cylZ(0.07, segLen * 0.98, M.steel, 0, 0, 0, 16));
        seg.add(box(0.032, 0.032, segLen * 0.9, i % 2 ? M.accent : M.dark, 0.073, 0, 0));

        arbSegs.push(seg);
    }

    arb.add(cylZ(0.1, 0.16, M.alu, ARB_AXIS[0], ARB_AXIS[1], arbEnd - 0.05, 20));

    /* =====================================================
       ANIMAZIONE
       ===================================================== */

    const pA = V(0, 0, 0);
    const pB = V(0, 0, 0);
    const dBottom = V(DAMP_TOP[0], DAMP_TOP[1], DAMP_TOP[2]);
    const dDir = V(0, 0, 0);

    let arbAng = 0;

    function update(t) {

        /* Corsa della ruota: sinusoide (buca) con una componente piu' rapida */

        const h = 0.3 * Math.sin(t * 1.9) + 0.05 * Math.sin(t * 5.7 + 0.6);
        const k = kin(h);

        /* Bracci e montante */

        lowerArm.rotation.x = k.thLow;
        upperArm.rotation.x = k.thUpArm;

        upright.position.set(0, k.low[1], k.low[0]);
        upright.rotation.x = k.thUpright;

        /* Rotazione della ruota (disco compreso) */

        spin.rotation.z = -t * 5;

        /* Push-rod e bilanciere */

        rocker.rotation.x = k.thRock;

        pA.set(ROCK_X, k.q[1], k.q[0]);
        pB.set(ROCK_X, k.a[1], k.a[0]);
        setLink(pushrod, pA, pB);

        /* Tirante dello sterzo */

        const [ty, tz] = rot(TIE_LOCAL[1], TIE_LOCAL[2], k.thUpright);

        pA.set(TIE_IN[0], TIE_IN[1], TIE_IN[2]);
        pB.set(TIE_LOCAL[0], k.low[1] + ty, k.low[0] + tz);
        setLink(tieRod, pA, pB);

        /* Ammortizzatore: corpo fisso al telaio, stelo sul bilanciere */

        const [by, bz] = rot(ROCK_B[1], ROCK_B[0], k.thRock);

        pB.set(DAMP_X, ROCK[1] + by, ROCK[0] + bz);
        dDir.subVectors(pB, dBottom);

        const dLen = dDir.length();

        damper.position.copy(dBottom);
        damper.quaternion.setFromUnitVectors(UP, dDir.multiplyScalar(1 / dLen));

        rod.position.y = BODY_H;
        rod.scale.y = Math.max(dLen - BODY_H, 0.01);

        dustBoot.position.y = bootBase;
        dustBoot.scale.y = Math.max(dLen - bootBase - 0.15, 0.05);

        coil.position.y = SEAT_LOW + 0.02;
        coil.scale.y = Math.max(dLen - SEAT_TOP_OFF - SEAT_LOW - 0.02, 0.1) / springNat;

        seatTop.position.y = dLen - SEAT_TOP_OFF;
        eye.position.y = dLen;

        /* Biella e barra antirollio */

        const [cy, cz] = rot(ROCK_C[1], ROCK_C[0], k.thRock);

        pA.set(ROCK_X, ROCK[1] + cy, ROCK[0] + cz);

        const ddx = ARB_AXIS[0] - pA.x;
        const ddy = ARB_AXIS[1] - pA.y;
        const ddz = ARB_Z - pA.z;
        const rr = Math.hypot(ddx, ddy);
        const kk = (dropLen * dropLen - ddz * ddz - ddx * ddx - ddy * ddy - ARB_R * ARB_R) / (2 * ARB_R);
        const ac = Math.acos(Math.max(-1, Math.min(1, kk / rr)));
        const phi = Math.atan2(ddy, ddx);

        const s1 = phi + ac;
        const s2 = phi - ac;

        arbAng = Math.abs(wrapAngle(s1 - arbAng)) <= Math.abs(wrapAngle(s2 - arbAng)) ? s1 : s2;
        arbAng = wrapAngle(arbAng);

        lever.rotation.z = arbAng;

        for (let i = 0; i < segments; i++) {
            arbSegs[i].rotation.z = arbAng * (1 - (i + 0.5) / segments);
        }

        pB.set(
            ARB_AXIS[0] + ARB_R * Math.cos(arbAng),
            ARB_AXIS[1] + ARB_R * Math.sin(arbAng),
            ARB_Z
        );

        setLink(dropLink, pA, pB);

    }

    g.userData.update = update;
    update(0);

    return g;
}
