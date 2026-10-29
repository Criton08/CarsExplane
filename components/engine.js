import * as THREE from "three";
import { mat, mesh, bar, pipe, alongX, palette } from "./common.js";

/* =========================================================
   MOTORE V (V6 / V10 / V12) - modello procedurale dettagliato
   Albero motore lungo X, campana/cambio verso +X, distribuzione
   e accessori verso -X. Bancate ruotate attorno a X (angolo V).
   ========================================================= */

const PITCH = 1.15;       // interasse cilindri
const CR = 0.34;          // raggio di manovella
const CL = 1.25;          // lunghezza biella
const STAG = 0.12;        // sfalsamento tra le due bancate (bielle affiancate)
const TWO_PI = Math.PI * 2;
const OMEGA = 7;          // rad/s dell'albero motore

/* ===== HELPER GEOMETRICI ===== */

/* Parallelepipedo con spigoli smussati (Extrude con bevel) */

function rbox(w, h, d, r = 0.04) {
    const bw = Math.max(w - 2 * r, 0.01);
    const bh = Math.max(h - 2 * r, 0.01);
    const bd = Math.max(d - 2 * r, 0.01);
    const s = new THREE.Shape();

    s.moveTo(-bw / 2, -bh / 2);
    s.lineTo(bw / 2, -bh / 2);
    s.lineTo(bw / 2, bh / 2);
    s.lineTo(-bw / 2, bh / 2);
    s.closePath();

    const g = new THREE.ExtrudeGeometry(s, {
        depth: bd,
        bevelEnabled: true,
        bevelThickness: r,
        bevelSize: r,
        bevelSegments: 2,
        curveSegments: 1
    });

    g.translate(0, 0, -bd / 2);
    return g;
}

/* Solido di rivoluzione attorno a Y da punti [raggio, y] */

function lathe(points, segments = 32) {
    return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/* Cilindro con asse X */

function cylX(r, h, material, x, y, z, seg = 20) {
    return alongX(mesh(new THREE.CylinderGeometry(r, r, h, seg), material, x, y, z));
}

/* InstancedMesh da una lista di {p, r, s} */

function inst(parent, geometry, material, items) {
    const im = new THREE.InstancedMesh(geometry, material, items.length);
    const d = new THREE.Object3D();

    items.forEach((it, i) => {
        d.position.set(...it.p);
        d.rotation.set(...(it.r || [0, 0, 0]));
        d.scale.set(...(it.s || [1, 1, 1]));
        d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
    });

    im.instanceMatrix.needsUpdate = true;
    parent.add(im);
    return im;
}

/* Inviluppo convesso 2D (monotone chain) */

function convexHull(points) {
    const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    const upper = [];

    pts.forEach((p) => {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
        lower.push(p);
    });

    for (let i = pts.length - 1; i >= 0; i--) {
        const p = pts[i];
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
        upper.push(p);
    }

    lower.pop();
    upper.pop();
    return lower.concat(upper);
}

/* Elica per molle valvola */

class Helix extends THREE.Curve {
    constructor(radius, height, turns) {
        super();
        this.radius = radius;
        this.height = height;
        this.turns = turns;
    }

    getPoint(t, target = new THREE.Vector3()) {
        const a = t * this.turns * TWO_PI;
        return target.set(Math.cos(a) * this.radius, t * this.height, Math.sin(a) * this.radius);
    }
}

/* Cinghia / catena che avvolge un insieme di pulegge (piano YZ a x fissa) */

function makeBelt(list, x, material) {
    const pts = [];

    list.forEach(({ y, z, r }) => {
        for (let i = 0; i < 16; i++) {
            const a = (i / 16) * TWO_PI;
            pts.push([z + Math.cos(a) * (r + 0.03), y + Math.sin(a) * (r + 0.03)]);
        }
    });

    const hull = convexHull(pts);
    const curve = new THREE.CatmullRomCurve3(hull.map(([z, y]) => new THREE.Vector3(0, y, z)), true);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, hull.length * 3, 0.035, 6, true), material);

    m.scale.x = 3;
    m.position.x = x;
    return m;
}

/* ===== COSTRUZIONE ===== */

export function buildEngine(p) {

    const c = palette(p);
    const g = new THREE.Group();
    const body = new THREE.Group();

    body.position.y = -0.5;
    g.add(body);

    const cylinders = p.cyl || 6;
    const perBank = Math.ceil(cylinders / 2);
    const len = perBank * PITCH;
    const lenB = len + 0.1;
    const deg = Math.min(120, Math.max(40, p.bank || 90));
    const half = (deg * Math.PI) / 360;
    const turbos = p.turbos ? 2 : 0;
    const hybrid = !!p.hybrid;
    const E = len / 2 + 0.28;                 // estremita' del blocco (posteriore)
    const xf = -E - 0.55;                     // piano cinghia di distribuzione
    const xk = (k) => (k - (perBank - 1) / 2) * PITCH;

    /* Punto nel riferimento bancata -> mondo */

    const bankPoint = (s, x, y, z) => {
        const b = s * half;
        return new THREE.Vector3(x + s * STAG, y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b));
    };

    /* ===== MATERIALI ===== */

    const M = {
        glass: new THREE.MeshPhysicalMaterial({ color: 0x9fa7b3, metalness: 0.25, roughness: 0.25, transparent: true, opacity: 0.2, depthWrite: false }),
        smoke: new THREE.MeshPhysicalMaterial({ color: 0x202226, metalness: 0.1, roughness: 0.2, transparent: true, opacity: 0.5, depthWrite: false, clearcoat: 1 }),
        piston: mat(0xdadce0, 0.85, 0.3, { side: THREE.DoubleSide }),
        rod: mat(0xa9adb4, 0.9, 0.28),
        crank: mat(0x5a5d63, 0.9, 0.32),
        cam: mat(0x6b6f76, 0.9, 0.3),
        iron: mat(0x4b4743, 0.7, 0.5),
        cast: mat(0x6e655d, 0.65, 0.5),
        plastic: mat(0x141519, 0.0, 0.55),
        bronze: mat(0xb08d57, 0.9, 0.35),
        copper: mat(0x8a5a2b, 0.7, 0.45),
        hose: mat(0x101114, 0.05, 0.85),
        thin: mat(0xc3c6cc, 0.75, 0.3, { side: THREE.DoubleSide }),
        accentD: mat(p.accent, 0.35, 0.4, { side: THREE.DoubleSide }),
        glow: new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0xff4400, emissiveIntensity: 0.4, metalness: 0.2, roughness: 0.45 })
    };

    /* Fasi dei perni di manovella */

    let step = 2;
    while (perBank % step === 0 && step < perBank) step++;
    const phases = [];
    for (let k = 0; k < perBank; k++) phases.push(((k * step) % perBank) * TWO_PI / perBank);

    /* ===== GEOMETRIE CONDIVISE ===== */

    const G = {
        hex: new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6),
        piston: lathe([
            [0, 0.35], [0.32, 0.35], [0.34, 0.32], [0.34, 0.22], [0.3, 0.2], [0.3, 0.17], [0.34, 0.17], [0.34, 0.12],
            [0.3, 0.12], [0.3, 0.09], [0.34, 0.09], [0.34, 0.04], [0.3, 0.04], [0.3, 0.01], [0.34, 0.01], [0.34, -0.25],
            [0.3, -0.25], [0.3, 0.0], [0, 0.0]
        ], 28),
        pin: new THREE.CylinderGeometry(0.085, 0.085, 0.62, 12),
        shank: new THREE.CylinderGeometry(0.05, 0.085, CL - 0.36, 4),
        eye: new THREE.CylinderGeometry(0.11, 0.11, 0.18, 14),
        big: new THREE.CylinderGeometry(0.22, 0.22, 0.18, 20),
        valveStem: new THREE.CylinderGeometry(0.022, 0.022, 0.52, 6),
        valveHead: new THREE.CylinderGeometry(0.1, 0.03, 0.04, 14),
        tappet: new THREE.CylinderGeometry(0.075, 0.075, 0.1, 12),
        spring: new THREE.TubeGeometry(new Helix(0.06, 0.3, 5), 50, 0.012, 5, false),
        coil: lathe([[0, 0], [0.1, 0], [0.1, 0.42], [0.07, 0.47], [0.07, 0.52], [0, 0.52]], 16),
        coilRing: new THREE.CylinderGeometry(0.108, 0.108, 0.05, 16),
        plug: new THREE.CylinderGeometry(0.04, 0.04, 0.7, 8),
        injector: new THREE.CylinderGeometry(0.05, 0.05, 0.3, 10),
        trumpet: lathe([[0.2, 0], [0.17, 0.06], [0.13, 0.16], [0.12, 0.3]], 20),
        torus: new THREE.TorusGeometry(1, 0.025, 6, 16)
    };

    G.piston.computeVertexNormals();
    G.shank.rotateY(Math.PI / 4);
    G.shank.scale(0.7, 1, 1.25);
    G.eye.rotateZ(Math.PI / 2);
    G.big.rotateZ(Math.PI / 2);
    G.pin.rotateZ(Math.PI / 2);

    /* Pulegge con gole e bulloni */

    const pulleyCache = new Map();
    const pulley = (r, material, bolts = 3) => {
        const grp = new THREE.Group();
        let geo = pulleyCache.get(r);

        if (!geo) {
            geo = lathe([[0.06, -0.08], [r + 0.03, -0.08], [r + 0.03, -0.05], [r - 0.02, -0.03], [r - 0.02, 0.03],
                [r + 0.03, 0.05], [r + 0.03, 0.08], [0.06, 0.08]], 36);
            pulleyCache.set(r, geo);
        }

        grp.add(alongX(mesh(geo, material)));

        for (let i = 0; i < bolts; i++) {
            const a = (i / bolts) * TWO_PI;
            grp.add(cylX(r * 0.1, 0.05, M.plastic, 0.09, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 8));
        }

        return grp;
    };

    /* Tubo con fascette alle estremita' */

    const hoseWithClamps = (points, radius, material, clampRadius) => {
        const curve = new THREE.CatmullRomCurve3(points.map((q) => (q.isVector3 ? q : new THREE.Vector3(...q))));
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, radius, 8, false), material);

        body.add(m);

        [0.05, 0.95].forEach((t) => {
            const cl = new THREE.Mesh(G.torus, M.thin);

            cl.position.copy(curve.getPointAt(t));
            cl.scale.setScalar(clampRadius || radius * 1.25);
            cl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(t));
            body.add(cl);
        });

        return curve;
    };

    /* ===== BASAMENTO, COPPA, VOLANO CAMPANA ===== */

    const crankcase = mesh(rbox(len + 0.5, 1.3, 2.1, 0.05), M.glass, 0, -0.25, 0);

    body.add(crankcase);

    /* Flange superiore e nervature esterne */

    const ribItems = [];
    for (let i = 0; i <= perBank; i++) {
        const x = (i - perBank / 2) * PITCH;
        [-1, 1].forEach((sd) => ribItems.push({ p: [x, -0.25, sd * 1.07] }));
    }
    inst(body, rbox(0.08, 1.15, 0.09, 0.02), c.alu, ribItems);

    /* Coppa olio con alettature */

    body.add(mesh(rbox(len + 0.6, 0.6, 1.8, 0.1), c.dark, 0, -1.22, 0));
    body.add(mesh(rbox(len + 0.8, 0.09, 2.2, 0.03), c.alu, 0, -0.93, 0));

    const finItems = [];
    for (let i = 0; i < Math.round(len / 0.2); i++) {
        finItems.push({ p: [-len / 2 + 0.2 + i * 0.2, -1.28, 0] });
    }
    inst(body, rbox(0.05, 0.42, 1.9, 0.015), c.alu, finItems);
    body.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 6), c.steel, 0.2, -1.55, 0));

    const boltItems = [];
    for (let i = 0; i < perBank * 2 + 1; i++) {
        const x = -len / 2 - 0.2 + i * ((len + 0.4) / (perBank * 2));
        [-1, 1].forEach((sd) => boltItems.push({ p: [x, -0.86, sd * 1.05] }));
    }
    inst(body, G.hex, c.steel, boltItems);

    /* Filtri olio (uno per lato) */

    const fx = len / 2 - 0.9;
    [-1, 1].forEach((sd) => {
        const f = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.6, 24), turbos ? c.accent : c.orange, fx, -0.8, sd * 1.5);
        f.rotation.x = Math.PI / 2;
        body.add(f);
        const ad = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 12), M.bronze, fx, -0.8, sd * 1.15);
        ad.rotation.x = Math.PI / 2;
        body.add(ad);
    });

    /* ===== ALBERO MOTORE (gruppo rotante) ===== */

    const crank = new THREE.Group();

    body.add(crank);

    const xs = hybrid ? xf - 1.55 : xf - 0.6;
    const xeShaft = E + 0.5;

    crank.add(cylX(0.2, xeShaft - xs, M.crank, (xs + xeShaft) / 2, 0, 0));

    /* Contrappesi e perni */

    const web = (() => {
        const sh = new THREE.Shape();
        const pts = [];

        for (let a = -Math.PI / 2 - 1.0; a <= -Math.PI / 2 + 1.0; a += 0.2) pts.push([0.72 * Math.cos(a), 0.72 * Math.sin(a)]);
        pts.push([0.25, 0.0]);
        for (let a = -0.3; a <= Math.PI + 0.3; a += 0.25) pts.push([0.24 * Math.cos(a), CR + 0.24 * Math.sin(a)]);
        pts.push([-0.25, 0.0]);
        sh.moveTo(pts[0][0], pts[0][1]);
        pts.slice(1).forEach((q) => sh.lineTo(q[0], q[1]));
        sh.closePath();

        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false });

        geo.rotateY(Math.PI / 2);
        geo.translate(-0.05, 0, 0);
        return geo;
    })();

    for (let k = 0; k < perBank; k++) {
        const x = xk(k);
        const ph = phases[k];

        crank.add(cylX(0.15, 0.6, M.crank, x, CR * Math.cos(ph), CR * Math.sin(ph), 16));

        [-0.33, 0.33].forEach((dx) => {
            const w = mesh(web, M.crank, x + dx, 0, 0);

            w.rotation.x = ph;
            crank.add(w);
        });
    }

    for (let i = 0; i <= perBank; i++) {
        crank.add(cylX(0.27, 0.12, M.iron, (i - perBank / 2) * PITCH, 0, 0, 20));
    }

    /* Volano con corona dentata, frizione e bulloni */

    const xfw = E + 0.55;
    const fw = alongX(mesh(lathe([[0.15, -0.12], [0.5, -0.12], [0.55, -0.06], [0.92, -0.06], [0.98, -0.1], [0.98, 0.1],
        [0.92, 0.06], [0.55, 0.06], [0.5, 0.12], [0.15, 0.12]], 48), M.iron, xfw, 0, 0));

    crank.add(fw);
    crank.add(cylX(0.9, 0.06, M.copper, xfw + 0.2, 0, 0, 40));
    crank.add(cylX(0.5, 0.1, c.accent, xfw + 0.28, 0, 0, 32));

    const teeth = [];
    for (let i = 0; i < 64; i++) {
        const a = (i / 64) * TWO_PI;
        teeth.push({ p: [xfw, 1.0 * Math.cos(a), 1.0 * Math.sin(a)], r: [a, 0, 0] });
    }
    inst(crank, new THREE.BoxGeometry(0.2, 0.08, 0.06), c.steel, teeth);

    const fwBolts = [];
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TWO_PI;
        fwBolts.push({ p: [xfw - 0.13, 0.62 * Math.cos(a), 0.62 * Math.sin(a)], r: [0, 0, Math.PI / 2] });
    }
    inst(crank, G.hex, c.steel, fwBolts);

    /* Campana (semitrasparente) con flangia */

    const bell = alongX(mesh(lathe([[1.3, 0], [1.22, 0.45], [1.0, 0.85], [0.7, 1.15]], 40), M.glass, E + 1.0, 0, 0));

    bell.material = M.glass.clone();
    bell.material.side = THREE.DoubleSide;
    bell.rotation.z = -Math.PI / 2;
    bell.position.x = E + 0.12;
    body.add(bell);
    body.add(cylX(1.33, 0.1, c.alu, E + 0.12, 0, 0, 40));

    /* ===== PULEGGE E CINGHIE ANTERIORI ===== */

    const spinners = [];     // {obj, k, off}: giri proporzionali all'albero
    const timing = [{ y: 0, z: 0, r: 0.42 }];

    const crankPulley = pulley(0.42, c.steel, 4);

    crankPulley.position.x = xf;
    crank.add(crankPulley);

    const crankPulley2 = pulley(0.3, c.dark, 3);

    crankPulley2.position.x = xf - 0.35;
    crank.add(crankPulley2);

    crank.add(cylX(0.1, 0.1, c.steel, xs - 0.02, 0, 0, 6));

    /* ===== BANCATE ===== */

    const cyls = [];         // {piston, rod, phase, beta}
    const cams = [];         // gruppi albero a camme
    const camBelt = [];

    [-1, 1].forEach((s) => {

        const bank = new THREE.Group();

        bank.position.x = s * STAG;
        bank.rotation.x = s * half;
        body.add(bank);

        /* Blocco cilindri e testata */

        bank.add(mesh(rbox(lenB, 1.7, 1.5, 0.05), M.glass, 0, 1.2, 0));
        bank.add(mesh(rbox(lenB + 0.04, 0.06, 1.56, 0.02), c.alu, 0, 2.07, 0));
        bank.add(mesh(rbox(lenB, 0.68, 1.5, 0.04), M.glass, 0, 2.41, 0));

        const frame = [];
        for (let i = 0; i <= perBank; i++) {
            const x = (i - perBank / 2) * PITCH;

            [-1, 1].forEach((sd) => frame.push({ p: [x, 2.42, sd * 0.72] }));
        }
        inst(bank, rbox(0.1, 0.62, 0.1, 0.02), c.alu, frame);
        [-1, 1].forEach((sd) => {
            bank.add(mesh(rbox(lenB, 0.08, 0.12, 0.02), c.alu, 0, 2.11, sd * 0.72));
            bank.add(mesh(rbox(lenB, 0.08, 0.12, 0.02), c.alu, 0, 2.73, sd * 0.72));
        });

        /* Nervature del blocco e camicia cilindri (anelli) */

        const sleeves = [];
        for (let k = 0; k < perBank; k++) {
            sleeves.push({ p: [xk(k), 2.03, 0], r: [Math.PI / 2, 0, 0] });
            sleeves.push({ p: [xk(k), 0.4, 0], r: [Math.PI / 2, 0, 0] });
        }
        inst(bank, new THREE.TorusGeometry(0.43, 0.035, 8, 28), c.steel, sleeves);

        /* Coperchio punterie: telaio con finestre, nervature e bulloni */

        [-1, 1].forEach((sd) => bank.add(mesh(rbox(lenB - 0.1, 0.25, 0.16, 0.03), c.accent, 0, 2.875, sd * 0.62)));

        const cross = [];
        const cbolts = [];
        for (let i = 0; i <= perBank; i++) {
            const x = (i - perBank / 2) * PITCH;

            cross.push({ p: [x, 2.875, 0] });
            [-1, 1].forEach((sd) => cbolts.push({ p: [x, 3.02, sd * 0.62] }));
        }
        inst(bank, rbox(0.14, 0.25, 1.4, 0.03), c.accent, cross);
        inst(bank, G.hex, c.steel, cbolts);

        const wells = [];
        for (let k = 0; k < perBank; k++) wells.push({ p: [xk(k), 2.9, 0] });
        inst(bank, lathe([[0.17, -0.15], [0.17, 0.15], [0.12, 0.15], [0.12, -0.15]], 18), M.accentD, wells);

        /* Bocchettone olio sul coperchio */

        bank.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 18), c.accent, xk(0) - 0.4, 3.05, 0.4));
        bank.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12), c.dark, xk(0) - 0.4, 3.13, 0.4));

        /* Cilindri: pistoni, spinotti e bielle */

        for (let k = 0; k < perBank; k++) {

            const pg = new THREE.Group();

            pg.position.set(xk(k), CR + CL, 0);
            pg.add(new THREE.Mesh(G.piston, M.piston));
            pg.add(new THREE.Mesh(G.pin, c.steel));

            const rg = new THREE.Group();

            rg.add(new THREE.Mesh(G.eye, M.rod));
            const shank = new THREE.Mesh(G.shank, M.rod);
            shank.position.y = -CL / 2;
            rg.add(shank);
            const big = new THREE.Mesh(G.big, M.rod);
            big.position.y = -CL;
            rg.add(big);
            pg.add(rg);
            bank.add(pg);

            cyls.push({ piston: pg, rod: rg, phase: phases[k], beta: s * half });
        }

        /* Valvole, punterie e molle (istanziate) */

        const stems = [];
        const heads = [];
        const tappets = [];
        const springs = [];
        const plugs = [];
        const coils = [];
        const rings = [];
        const injs = [];

        for (let k = 0; k < perBank; k++) {
            const x = xk(k);

            [-1, 1].forEach((cz) => {
                [-0.22, 0.22].forEach((dx) => {
                    const z = cz * 0.42;

                    stems.push({ p: [x + dx, 2.36, z] });
                    heads.push({ p: [x + dx, 2.1, z] });
                    tappets.push({ p: [x + dx, 2.46, z] });
                    springs.push({ p: [x + dx, 2.15, z] });
                });
            });

            plugs.push({ p: [x, 2.5, 0] });
            coils.push({ p: [x, 2.88, 0] });
            rings.push({ p: [x, 3.1, 0] });
            injs.push({ p: [x + 0.3, 2.45, -s * 0.82] });
        }

        inst(bank, G.valveStem, c.steel, stems);
        inst(bank, G.valveHead, M.cam, heads);
        inst(bank, G.tappet, c.steel, tappets);
        inst(bank, G.spring, c.steel, springs);
        inst(bank, G.plug, c.steel, plugs);
        inst(bank, G.coil, M.plastic, coils);
        inst(bank, G.coilRing, c.accent, rings);
        inst(bank, G.injector, M.plastic, injs);

        /* Rail carburante */

        bank.add(alongX(mesh(new THREE.CylinderGeometry(0.06, 0.06, lenB - 0.2, 10), c.steel, 0, 2.6, -s * 0.82)));

        /* Alberi a camme con lobi e puleggia */

        const xfL = xf - s * STAG;
        const xRear = lenB / 2 + 0.1;
        const lobeGeo = (() => {
            const sh = new THREE.Shape();

            sh.absellipse(0.04, 0, 0.21, 0.13, 0, TWO_PI, false, 0);

            const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false, curveSegments: 14 });

            geo.rotateY(Math.PI / 2);
            geo.translate(-0.08, 0, 0);
            return geo;
        })();

        [-1, 1].forEach((cz) => {

            const cg = new THREE.Group();
            const shaftLen = xRear - xfL;

            cg.position.set(0, 2.62, cz * 0.45);
            cg.add(cylX(0.07, shaftLen, M.cam, (xRear + xfL) / 2, 0, 0, 10));

            for (let k = 0; k < perBank; k++) {
                [-0.22, 0.22].forEach((dx, i) => {
                    const lobe = mesh(lobeGeo, M.cam, xk(k) + dx, 0, 0);

                    lobe.rotation.x = -phases[k] * 0.5 + (cz > 0 ? 0.9 : 0) + i * 0.25;
                    cg.add(lobe);
                });
            }

            const pl = pulley(0.34, c.steel, 3);

            pl.position.x = xfL;
            cg.add(pl);
            bank.add(cg);
            cams.push({ obj: cg, off: cz > 0 ? 0.3 : 0 });

            const wp = bankPoint(s, 0, 2.62, cz * 0.45);

            camBelt.push({ y: wp.y, z: wp.z, r: 0.34 });
        });
    });

    /* Cinghia di distribuzione (profilo calcolato sulle pulegge) */

    body.add(makeBelt(timing.concat(camBelt), xf, M.hose));

    /* ===== ACCESSORI: alternatore, compressore A/C, cinghia servizi ===== */

    const accBelt = [{ y: 0, z: 0, r: 0.3 }];
    const accSpin = [];

    [{ z: 1.65, y: 0.05, r: 0.17, ac: false }, { z: -1.6, y: -0.1, r: 0.24, ac: true }].forEach((a) => {

        const bodyAcc = cylX(a.ac ? 0.32 : 0.3, 0.6, a.ac ? c.steel : c.alu, xf - 0.05, a.y, a.z, 24);

        body.add(bodyAcc);
        body.add(cylX(a.ac ? 0.28 : 0.31, 0.06, c.dark, xf - 0.38, a.y, a.z, 24));

        const pl = pulley(a.r, a.ac ? c.accent : c.dark, 3);

        pl.position.set(xf - 0.35, a.y, a.z);
        body.add(pl);
        accSpin.push({ obj: pl, k: 0.3 / a.r });
        accBelt.push({ y: a.y, z: a.z, r: a.r });

        /* Staffa di fissaggio al blocco */

        body.add(bar(new THREE.Vector3(xf + 0.2, a.y, a.z), new THREE.Vector3(-E + 0.1, 0.1, a.z * 0.7), 0.05, c.steel));

        const sd = Math.sign(a.z);
        body.add(mesh(rbox(0.5, 0.18, 0.18, 0.04), M.plastic, xf + 0.25, a.y + sd * 0.0, a.z + sd * 0.3));
    });

    const idler = pulley(0.16, c.steel, 3);

    idler.position.set(xf - 0.35, 0.95, 0.2);
    body.add(idler);
    accSpin.push({ obj: idler, k: 1.9 });
    accBelt.push({ y: 0.95, z: 0.2, r: 0.16 });
    body.add(makeBelt(accBelt, xf - 0.35, M.hose));

    /* ===== ASPIRAZIONE: plenum, trombette, corpo farfallato, condotti ===== */

    const valleyY = 2.45 * Math.cos(half) + 0.55;
    const zPort = bankPoint(1, 0, 2.35, -0.72).z;
    const zHalf = Math.max(0.34, Math.min(0.6, zPort - 0.12));
    const plen = len * 0.8;
    const xt = plen / 2 + 0.45;

    body.add(mesh(rbox(plen, 0.8, zHalf * 2, 0.12), M.smoke, 0, valleyY, 0));
    body.add(mesh(rbox(plen + 0.1, 0.1, zHalf * 2 + 0.06, 0.03), c.accent, 0, valleyY + 0.45, 0));
    [-1, 1].forEach((sd) => body.add(mesh(rbox(0.1, 0.82, zHalf * 2 + 0.05, 0.03), c.accent, sd * (plen / 2), valleyY, 0)));

    const trumpets = [];

    [-1, 1].forEach((s) => {
        for (let k = 0; k < perBank; k++) {
            const x = xk(k) + s * STAG;
            const zs = Math.max(0.1, zHalf - 0.28);

            trumpets.push({ p: [x, valleyY, s * zs], r: [s * Math.PI / 2, 0, 0] });

            /* Condotto dal plenum alla porta di aspirazione */

            const port = bankPoint(s, xk(k), 2.35, -s * 0.72);
            const start = new THREE.Vector3(x, valleyY, s * zHalf * 0.95);
            const mid = start.clone().lerp(port, 0.5);

            mid.y += 0.08;
            body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, mid, port]), 14, 0.13, 8, false), c.dark));
            body.add(bar(port, port.clone().add(new THREE.Vector3(0, s * 0.0, s * -0.06)), 0.19, c.alu));
        }
    });
    inst(body, G.trumpet, c.steel, trumpets);

    /* Corpo farfallato */

    const throttle = alongX(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 24), c.alu, xt, valleyY, 0));

    body.add(throttle);
    body.add(cylX(0.34, 0.08, c.steel, xt + 0.28, valleyY, 0, 24));

    const plate = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 24), c.dark, xt + 0.1, valleyY, 0);

    plate.rotation.set(0, 0, 0);
    body.add(plate);
    body.add(mesh(rbox(0.16, 0.16, 0.16, 0.03), M.plastic, xt, valleyY + 0.35, 0.2));
    body.add(bar(new THREE.Vector3(xt + 0.1, valleyY, -0.34), new THREE.Vector3(xt + 0.1, valleyY, 0.34), 0.025, c.steel));

    /* Condotto aria o tubi di sovralimentazione (dopo i turbo) */

    if (!turbos) {
        hoseWithClamps([
            [xt + 0.3, valleyY, 0], [xt + 0.8, valleyY, 0], [xt + 1.2, valleyY + 0.3, 0], [xt + 1.55, valleyY + 0.5, 0]
        ], 0.27, M.hose, 0.31);
        body.add(mesh(rbox(0.9, 0.6, 0.8, 0.08), M.plastic, xt + 2.0, valleyY + 0.5, 0));
        body.add(mesh(rbox(0.94, 0.08, 0.84, 0.03), c.accent, xt + 2.0, valleyY + 0.84, 0));
    } else {
        body.add(mesh(new THREE.SphereGeometry(0.3, 16, 12), c.steel, xt + 0.7, valleyY, 0));
    }

    /* ===== SCARICO: collettori curvi, collettori e turbo ===== */

    const turboWheels = [];

    [-1, 1].forEach((s) => {

        const out = new THREE.Vector3(0, -Math.sin(half), s * Math.cos(half));
        const p0Ref = bankPoint(s, 0, 2.35, s * 0.7);
        const yc = p0Ref.y - 1.0;
        const zc = Math.abs(p0Ref.z) + 0.45;
        const xT = E + 1.3;
        const xEnd = turbos ? xT - 0.5 : E + 0.35;

        for (let k = 0; k < perBank; k++) {

            const P0 = bankPoint(s, xk(k), 2.35, s * 0.7);
            const P1 = P0.clone().addScaledVector(out, 0.28);
            const Q = new THREE.Vector3(P0.x + 0.05, (P1.y + yc) / 2 + 0.1, P1.z + s * 0.25);
            const R = new THREE.Vector3(P0.x + 0.35, yc + 0.08, s * zc);

            body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P0, P1, Q, R]), 24, 0.11, 8, false), c.steel));
            body.add(bar(P0, P0.clone().addScaledVector(out, 0.07), 0.2, c.alu));

        }

        /* Collettore */

        const x0 = xk(0) + s * STAG;

        body.add(cylX(0.2, xEnd - x0 + 0.4, c.steel, (x0 - 0.4 + xEnd) / 2, yc, s * zc, 16));

        /* Scudo termico sul collettore */

        const shield = mesh(new THREE.CylinderGeometry(0.28, 0.28, xEnd - x0 - 0.2, 14, 1, true, 0, Math.PI), M.thin, (x0 + xEnd) / 2 + 0.1, yc + 0.02, s * zc);

        shield.rotation.z = Math.PI / 2;
        shield.rotation.x = s > 0 ? -0.3 : Math.PI + 0.3;
        body.add(shield);

        if (turbos) {

            /* Turbocompressore: asse lungo Z, turbina verso l'interno */

            const T = new THREE.Vector3(xT, yc, s * (zc + 0.42));
            const tg = new THREE.Group();

            tg.position.copy(T);
            tg.rotation.x = s * Math.PI / 2;
            body.add(tg);

            tg.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.35, 18), c.steel, 0, 0, 0));
            const turb = mesh(new THREE.SphereGeometry(0.5, 24, 16), M.cast, 0, -0.42, 0);

            turb.scale.set(1, 0.55, 1);
            tg.add(turb);
            tg.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 14), M.cast, -0.4, -0.42, 0).rotateZ(Math.PI / 2));
            tg.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.45, 18, 1, true), M.cast, 0, -0.73, 0));
            tg.add(mesh(new THREE.TorusGeometry(0.25, 0.04, 8, 20), c.steel, 0, -0.95, 0).rotateX(Math.PI / 2));

            const comp = mesh(new THREE.SphereGeometry(0.5, 24, 16), c.accent, 0, 0.42, 0);

            comp.scale.set(1, 0.55, 1);
            tg.add(comp);
            tg.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.4, 14), c.accent, 0.5, 0.42, 0).rotateZ(Math.PI / 2));
            tg.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.45, 20, 1, true), M.accentD, 0, 0.72, 0));
            tg.add(mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 22), c.steel, 0, 0.95, 0).rotateX(Math.PI / 2));

            /* Giranti: compressore e turbina */

            const bladeC = new THREE.BoxGeometry(0.2, 0.09, 0.012);
            const bladeT = new THREE.BoxGeometry(0.2, 0.08, 0.012);

            bladeC.rotateX(0.6);
            bladeT.rotateX(-0.6);

            const wheelC = new THREE.Group();
            const wheelT = new THREE.Group();

            wheelC.position.y = 0.68;
            wheelT.position.y = -0.64;
            wheelC.add(mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.14, 12), c.steel));
            wheelT.add(mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.14, 12), M.iron));

            for (let i = 0; i < 10; i++) {
                const a = (i / 10) * TWO_PI;
                const bc = mesh(bladeC, c.steel, Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15);
                const bt = mesh(bladeT, M.iron, Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15);

                bc.rotation.y = a;
                bt.rotation.y = a;
                wheelC.add(bc);
                wheelT.add(bt);
            }

            tg.add(wheelC);
            tg.add(wheelT);
            turboWheels.push({ obj: wheelC, k: 1 }, { obj: wheelT, k: 1 });

            /* Downpipe */

            const turbineOut = new THREE.Vector3(xT, yc, s * (zc + 0.42 - 0.95));

            body.add(pipe([
                turbineOut.toArray(),
                [xT, yc, s * (zc - 0.45)],
                [xT + 0.2, yc - 0.55, s * (zc - 1.0)],
                [xT + 0.8, -1.0, s * 1.35],
                [xT + 1.7, -1.05, s * 0.95]
            ], 0.23, c.steel));
            body.add(cylX(0.28, 0.25, c.steel, xT + 1.75, -1.05, s * 0.95, 16));

            /* Tubo di sovralimentazione verso il corpo farfallato */

            const cout = new THREE.Vector3(xT + 0.7, yc, s * (zc + 0.84));

            hoseWithClamps([
                cout,
                [xT + 1.2, yc + 0.5, s * (zc + 0.3)],
                [xT + 0.9, valleyY - 0.5, s * 1.2],
                [xt + 0.7, valleyY, s * 0.25]
            ], 0.19, M.hose, 0.23);

            /* Presa d'aria con cono */

            body.add(mesh(new THREE.CylinderGeometry(0.4, 0.3, 0.2, 20, 1, true), M.hose, T.x, T.y - s * 0, T.z + s * 1.15).rotateX(Math.PI / 2));

            /* Linea olio al turbo con raccordi */

            hoseWithClamps([
                [fx, -0.8, s * 1.5],
                [fx + 1.0, -1.1, s * 2.0],
                [xT - 0.2, yc - 0.7, s * (zc + 0.5)],
                [xT, yc - 0.3, s * (zc + 0.45)]
            ], 0.045, M.thin, 0.07);
        } else {

            /* Downpipe senza turbo */

            body.add(pipe([
                [xEnd, yc, s * zc],
                [E + 0.9, yc - 0.1, s * zc],
                [E + 1.5, -0.5, s * 1.7],
                [E + 2.4, -1.0, s * 1.05],
                [E + 3.4, -1.05, s * 0.95]
            ], 0.22, c.steel));
            body.add(cylX(0.27, 0.25, c.steel, E + 3.45, -1.05, s * 0.95, 16));

            /* Linea olio al radiatore olio */

            hoseWithClamps([
                [fx, -0.8, s * 1.5],
                [fx + 0.6, -0.5, s * 1.8],
                [fx + 1.3, -0.1, s * 1.55]
            ], 0.05, M.thin, 0.08);
            body.add(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), M.bronze, fx + 1.3, -0.1, s * 1.55));
        }
    });

    /* ===== CIRCUITO ACQUA: bocchettoni testate e raccordo a T ===== */

    const tee = new THREE.Vector3(E + 0.55, valleyY - 0.75, 0);

    [-1, 1].forEach((s) => {
        const neck = bankPoint(s, lenB / 2 + 0.1, 2.4, 0);

        body.add(cylX(0.15, 0.2, c.steel, neck.x, neck.y, neck.z, 14));
        hoseWithClamps([
            neck.clone().add(new THREE.Vector3(0.1, 0, 0)),
            [neck.x + 0.35, neck.y - 0.15, s * (Math.abs(neck.z) * 0.6)],
            [tee.x - 0.1, tee.y + 0.1, s * 0.15]
        ], 0.12, M.hose, 0.15);
    });

    body.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 14), c.alu, tee.x, tee.y, 0));
    body.add(mesh(new THREE.SphereGeometry(0.22, 12, 10), c.alu, tee.x, tee.y - 0.3, 0));
    hoseWithClamps([[tee.x, tee.y - 0.3, 0], [tee.x + 0.4, tee.y - 0.9, 0], [tee.x + 1.2, tee.y - 1.2, -0.4]], 0.14, M.hose, 0.18);

    /* ===== PARTE ELETTRICA (ibridi) ===== */

    let glowMat = null;
    const motorSpin = [];

    if (hybrid) {

        const mx = xf - 0.95;

        glowMat = M.glow;

        /* Motore-generatore anteriore: carcassa, alette, rotore */

        body.add(cylX(0.82, 0.62, c.orange, mx, 0, 0, 40));
        body.add(cylX(0.88, 0.08, c.dark, mx + 0.34, 0, 0, 40));
        body.add(cylX(0.88, 0.08, c.dark, mx - 0.34, 0, 0, 40));

        const fins = [];
        for (let i = 0; i < 6; i++) fins.push({ p: [mx - 0.25 + i * 0.1, 0, 0], r: [0, 0, Math.PI / 2] });
        inst(body, new THREE.CylinderGeometry(0.85, 0.85, 0.03, 40), c.dark, fins);

        const rotor = new THREE.Group();

        rotor.position.x = mx - 0.4;
        rotor.add(cylX(0.5, 0.05, c.dark, 0, 0, 0, 32));

        const mags = [];
        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * TWO_PI;
            mags.push({ p: [-0.04, 0.38 * Math.cos(a), 0.38 * Math.sin(a)], r: [a, 0, 0] });
        }
        inst(rotor, new THREE.BoxGeometry(0.05, 0.16, 0.1), c.orange, mags);
        crank.add(rotor);

        /* Inverter */

        const invY = 1.55;

        body.add(mesh(rbox(0.95, 0.5, 0.9, 0.06), c.dark, mx, invY, 0));
        body.add(mesh(rbox(0.9, 0.06, 0.85, 0.02), c.orange, mx, invY + 0.27, 0));

        /* Cavi arancioni: motore -> inverter -> parte posteriore */

        [-1, 1].forEach((sd) => {
            const zz = sd * 0.12;

            body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
                new THREE.Vector3(mx, 0.8, zz * 1.5), new THREE.Vector3(mx + 0.05, 1.1, zz), new THREE.Vector3(mx, 1.3, zz)
            ]), 12, 0.06, 8, false), glowMat));

            body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
                new THREE.Vector3(mx - 0.15, invY + 0.3, zz),
                new THREE.Vector3(mx - 0.15, 2.9, zz),
                new THREE.Vector3(mx + 0.3, 3.4, zz),
                new THREE.Vector3(0, 3.45, zz),
                new THREE.Vector3(E + 0.3, 3.45, zz),
                new THREE.Vector3(E + 0.7, 3.0, zz * 2)
            ]), 80, 0.07, 8, false), glowMat));

            body.add(cylX(0.1, 0.2, c.orange, E + 0.7, 3.0, zz * 2, 12).rotateZ(Math.PI / 4));
        });

        motorSpin.push(rotor);
    }

    /* ===== ANIMAZIONE ===== */

    const spinAcc = accSpin;
    const throttleBase = plate;

    const update = (t) => {

        const th0 = t * OMEGA;

        crank.rotation.x = th0;

        for (let i = 0; i < cyls.length; i++) {
            const cy = cyls[i];
            const a = th0 + cy.phase - cy.beta;
            const sn = Math.sin(a);
            const cs = Math.cos(a);

            cy.piston.position.y = CR * cs + Math.sqrt(CL * CL - CR * CR * sn * sn);
            cy.rod.rotation.x = -Math.asin((CR * sn) / CL);
        }

        for (let i = 0; i < cams.length; i++) cams[i].obj.rotation.x = th0 * 0.5 + cams[i].off;
        for (let i = 0; i < spinAcc.length; i++) spinAcc[i].obj.rotation.x = -th0 * spinAcc[i].k;
        for (let i = 0; i < turboWheels.length; i++) turboWheels[i].obj.rotation.y = t * 55;

        throttleBase.rotation.x = 0.9 + 0.5 * Math.sin(t * 1.3);

        if (glowMat) glowMat.emissiveIntensity = 0.45 + 0.4 * Math.sin(t * 3.2);
    };

    g.userData.update = update;
    update(0);

    return g;
}
