import * as THREE from "three";
import { mat, mesh, alongZ, palette } from "./common.js";

/* =========================================================
   RUOTA (usata anche da sospensioni)
   Asse della ruota lungo Z (z positivo = lato esterno).
   Pneumatico con battistrada a tasselli e scritte in rilievo,
   cerchio forgiato a razze reali, dado centrale, valvola, pesi.
   ========================================================= */

const DUMMY = new THREE.Object3D();

/* ===== FONT 3x5 PER LE SCRITTE IN RILIEVO ===== */

const GLYPHS = {
    A: ["010", "101", "111", "101", "101"],
    N: ["101", "111", "111", "111", "101"],
    T: ["111", "010", "010", "010", "010"],
    O: ["111", "101", "101", "101", "111"],
    M: ["101", "111", "111", "101", "101"],
    Y: ["101", "101", "010", "010", "010"],
    S: ["111", "100", "111", "001", "111"],
    P: ["111", "101", "111", "100", "100"],
    R: ["110", "101", "110", "101", "101"],
    V: ["101", "101", "101", "101", "010"],
    " ": ["000", "000", "000", "000", "000"]
};

/* ===== HELPER ===== */

function sectorShape(r0, r1, a0, a1) {
    const s = new THREE.Shape();

    s.absarc(0, 0, r1, a0, a1, false);
    s.absarc(0, 0, r0, a1, a0, true);
    s.closePath();

    return s;
}

/* Forma da una lista di punti [x, y] */

function polyShape(pts) {
    const s = new THREE.Shape();

    pts.forEach((pt, i) => {
        if (i === 0) {
            s.moveTo(pt[0], pt[1]);
        } else {
            s.lineTo(pt[0], pt[1]);
        }
    });

    s.closePath();

    return s;
}

/* Razza: sagoma estrusa con smusso */

function spokeGeometry(shape, R) {
    return new THREE.ExtrudeGeometry(shape, {
        depth: R * 0.1,
        curveSegments: 8,
        bevelEnabled: true,
        bevelThickness: R * 0.014,
        bevelSize: R * 0.012,
        bevelSegments: 3
    });
}

/* Sagome delle razze: Y / singola rastremata / gemella */

function buildSpokeShapes(R, rimR, count) {
    const r0 = R * 0.08;
    const rt = rimR * 0.985;
    const xAt = (y) => Math.sqrt(Math.max(rt * rt - y * y, 0));

    if (count <= 6) {
        /* Razza a Y: stelo che si biforca verso il canale */

        const ya = rt * Math.tan((Math.PI / count) * 0.55);
        const wa = R * 0.042;
        const rs = R * 0.36;
        const w0 = R * 0.075;
        const w1 = R * 0.05;

        const shape = polyShape([
            [r0, -w0],
            [rs, -w1],
            [xAt(ya + wa), -(ya + wa)],
            [xAt(ya - wa), -(ya - wa)],
            [rs + R * 0.1, 0],
            [xAt(ya - wa), ya - wa],
            [xAt(ya + wa), ya + wa],
            [rs, w1],
            [r0, w0]
        ]);

        return { shapes: [shape], twin: false };
    }

    if (count <= 9) {
        /* Razza singola rastremata con feritoia di alleggerimento */

        const shape = polyShape([
            [r0, -R * 0.085],
            [xAt(R * 0.05), -R * 0.05],
            [xAt(R * 0.05), R * 0.05],
            [r0, R * 0.085]
        ]);

        const slot = new THREE.Path();
        const sx0 = R * 0.28;
        const sx1 = R * 0.5;
        const sw = R * 0.018;

        slot.moveTo(sx0, -sw);
        slot.lineTo(sx1, -sw * 0.7);
        slot.lineTo(sx1, sw * 0.7);
        slot.lineTo(sx0, sw);
        slot.closePath();
        shape.holes.push(slot);

        return { shapes: [shape], twin: false };
    }

    /* Razze gemelle sottili che convergono al mozzo */

    const bar = polyShape([
        [r0, -R * 0.04],
        [xAt(R * 0.03), -R * 0.03],
        [xAt(R * 0.03), R * 0.03],
        [r0, R * 0.04]
    ]);

    return { shapes: [bar], twin: true };
}

/* ===== COSTRUZIONE ===== */

export function buildWheel(p, radius = 1.5) {

    p = p || {};

    const R = radius;
    const c = palette(p);
    const g = new THREE.Group();
    const spin = new THREE.Group();

    g.add(spin);

    const hw = R * 0.31;
    const rimR = R * 0.68;
    const spokeCount = p.spokes || 5;

    /* ===== MATERIALI ===== */

    const rubber = mat(0x101113, 0.0, 0.93);
    const letterMat = mat(0x4a4b50, 0.0, 0.8);
    const lipMat = mat(0xcfd2d8, 0.95, 0.16);
    const barrelMat = new THREE.MeshStandardMaterial({
        color: 0x9ea2aa, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide
    });
    const spokeMat = new THREE.MeshStandardMaterial({ color: 0x9ca1a9, metalness: 0.8, roughness: 0.34 });
    const accentMat = new THREE.MeshPhysicalMaterial({
        color: p.accent, metalness: 0.35, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12
    });
    const weightMat = mat(0x70737a, 0.8, 0.45);
    const darkMat = mat(0x0c0d0f, 0.3, 0.7);

    /* ===== PNEUMATICO: PROFILO LATHE ===== */

    /* Semiprofilo lato esterno: [raggio, z in frazione di hw], raggio crescente */

    const half = [
        [rimR, 0.78],
        [rimR + 0.01 * R, 0.9],
        [rimR + 0.03 * R, 0.985],
        [rimR + 0.045 * R, 0.945],
        [rimR + 0.062 * R, 0.96],
        [rimR + 0.1 * R, 0.985],
        [rimR + 0.17 * R, 1.0],
        [rimR + 0.24 * R, 0.985],
        [R * 0.95, 0.95],
        [R * 0.972, 0.86],
        [R * 0.984, 0.74],
        [R * 0.985, 0.66]
    ];

    const profile = [];

    half.forEach((pt) => profile.push(new THREE.Vector2(pt[0], -pt[1] * hw)));

    for (let i = half.length - 1; i >= 0; i--) {
        profile.push(new THREE.Vector2(half[i][0], half[i][1] * hw));
    }

    const tire = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), rubber);

    tire.rotation.x = Math.PI / 2;
    spin.add(tire);

    /* z del fianco in funzione del raggio (interpolazione lineare) */

    const zAt = (r) => {
        for (let i = 0; i < half.length - 1; i++) {
            if (r >= half[i][0] && r <= half[i + 1][0]) {
                const k = (r - half[i][0]) / (half[i + 1][0] - half[i][0] || 1);

                return (half[i][1] + (half[i + 1][1] - half[i][1]) * k) * hw;
            }
        }

        return hw;
    };

    /* ===== BATTISTRADA: TASSELLI A RILIEVO ===== */

    const lanes = [
        { z: 0, w: 0.2, n: 60, skew: 0.0, mirror: false },
        { z: 0.27, w: 0.17, n: 72, skew: 0.4, mirror: true },
        { z: 0.54, w: 0.19, n: 84, skew: 0.22, mirror: true }
    ];

    lanes.forEach((lane, li) => {
        const sides = lane.mirror ? [1, -1] : [1];
        const len = ((Math.PI * 2 * R) / lane.n) * 0.62;
        const geo = new THREE.BoxGeometry(R * 0.02, len, lane.w * hw);
        const inst = new THREE.InstancedMesh(geo, rubber, lane.n * sides.length);
        const qz = new THREE.Quaternion();
        const qx = new THREE.Quaternion();
        let idx = 0;

        sides.forEach((s) => {
            for (let i = 0; i < lane.n; i++) {
                const a = ((i + li * 0.5) / lane.n) * Math.PI * 2;

                qz.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
                qx.setFromAxisAngle(new THREE.Vector3(1, 0, 0), s * lane.skew);
                DUMMY.position.set(Math.cos(a) * R * 0.995, Math.sin(a) * R * 0.995, s * lane.z * hw);
                DUMMY.quaternion.copy(qz).multiply(qx);
                DUMMY.updateMatrix();
                inst.setMatrixAt(idx++, DUMMY.matrix);
            }
        });

        spin.add(inst);
    });

    /* ===== SCRITTE IN RILIEVO SUL FIANCO ===== */

    const px = R * 0.0105;
    const pixelGeo = new THREE.BoxGeometry(px * 0.92, px * 0.92, R * 0.006);
    const texts = ["ANATOMY SPORT", "SPORT ANATOMY"];
    const pixelPos = [];

    [1, -1].forEach((s, si) => {
        const word = texts[si];
        const rMid = rimR + R * 0.15;
        const totalAngle = (word.length * 4 * px) / rMid;
        const centre = si === 0 ? Math.PI * 0.62 : Math.PI * 0.38;

        for (let ci = 0; ci < word.length; ci++) {
            const glyph = GLYPHS[word[ci]];

            for (let row = 0; row < 5; row++) {
                for (let col = 0; col < 3; col++) {
                    if (glyph[row][col] === "1") {
                        const idx = ci * 4 + col;
                        const a = centre + s * (totalAngle / 2 - (idx * px) / rMid);
                        const rho = rimR + R * 0.12 + (4 - row) * px;

                        pixelPos.push([a, rho, s]);
                    }
                }
            }
        }
    });

    const letters = new THREE.InstancedMesh(pixelGeo, letterMat, pixelPos.length);

    pixelPos.forEach((pp, i) => {
        DUMMY.position.set(Math.cos(pp[0]) * pp[1], Math.sin(pp[0]) * pp[1], pp[2] * (zAt(pp[1]) + R * 0.001));
        DUMMY.rotation.set(0, 0, pp[0]);
        DUMMY.updateMatrix();
        letters.setMatrixAt(i, DUMMY.matrix);
    });

    spin.add(letters);

    /* ===== CERCHIO: CANALE CON LABBRO ===== */

    const rimPts = [
        [rimR * 0.915, 0.84], [rimR * 0.945, 0.9], [rimR + 0.03 * R, 0.9], [rimR + 0.032 * R, 0.86],
        [rimR + 0.005 * R, 0.82], [rimR - 0.005 * R, 0.6], [rimR * 0.93, 0.3], [rimR * 0.93, -0.3],
        [rimR - 0.005 * R, -0.6], [rimR + 0.005 * R, -0.82], [rimR + 0.032 * R, -0.86],
        [rimR + 0.03 * R, -0.9], [rimR * 0.945, -0.9], [rimR * 0.915, -0.84]
    ];

    const rimProfile = rimPts.map((pt) => new THREE.Vector2(pt[0], pt[1] * hw));
    const barrel = new THREE.Mesh(new THREE.LatheGeometry(rimProfile, 96), barrelMat);

    barrel.rotation.x = Math.PI / 2;
    spin.add(barrel);

    /* Anello lucido sul labbro e filetto colore accent */

    const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR + 0.03 * R, R * 0.008, 10, 96), lipMat);

    lip.position.z = hw * 0.9;
    spin.add(lip);

    const stripe = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.97, R * 0.006, 8, 96), accentMat);

    stripe.position.z = hw * 0.9;
    spin.add(stripe);

    /* ===== RAZZE FORGIATE ===== */

    const spokeSet = buildSpokeShapes(R, rimR, spokeCount);
    const spokeGeo = spokeSet.shapes.map((s) => spokeGeometry(s, R));
    const slots = spokeSet.twin ? Math.round(spokeCount / 2) : spokeCount;
    const spokeZ = hw * 0.38;

    for (let i = 0; i < slots; i++) {
        const base = (i / slots) * Math.PI * 2;

        if (spokeSet.twin) {
            [-0.13, 0.13].forEach((off) => {
                const sp = mesh(spokeGeo[0], spokeMat, 0, 0, spokeZ);

                sp.rotation.z = base + off;
                spin.add(sp);
            });
        } else {
            const sp = mesh(spokeGeo[0], spokeMat, 0, 0, spokeZ);

            sp.rotation.z = base;
            spin.add(sp);
        }
    }

    /* ===== MOZZO, DADO CENTRALE A SGANCIO RAPIDO ===== */

    spin.add(alongZ(mesh(new THREE.CylinderGeometry(R * 0.17, R * 0.17, R * 0.2, 40), spokeMat, 0, 0, R * 0.14)));
    spin.add(alongZ(mesh(new THREE.CylinderGeometry(R * 0.135, R * 0.145, R * 0.04, 40), lipMat, 0, 0, R * 0.235)));
    spin.add(mesh(new THREE.TorusGeometry(R * 0.115, R * 0.012, 8, 40), accentMat, 0, 0, R * 0.258));
    spin.add(alongZ(mesh(new THREE.CylinderGeometry(R * 0.095, R * 0.095, R * 0.05, 8), lipMat, 0, 0, R * 0.275)));
    spin.add(alongZ(mesh(new THREE.CylinderGeometry(R * 0.03, R * 0.03, R * 0.055, 16), darkMat, 0, 0, R * 0.28)));

    [0, Math.PI].forEach((a) => {
        const wing = mesh(
            new THREE.BoxGeometry(R * 0.15, R * 0.05, R * 0.035),
            lipMat,
            Math.cos(a) * R * 0.17, Math.sin(a) * R * 0.17, R * 0.28
        );

        spin.add(wing);
    });

    /* Bulloni nascosti sotto il tappo (anello di teste visibili sul mozzo) */

    const lugGeo = new THREE.CylinderGeometry(R * 0.018, R * 0.018, R * 0.02, 6);
    const lugs = new THREE.InstancedMesh(lugGeo, c.steel, 5);

    for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;

        DUMMY.position.set(Math.cos(a) * R * 0.14, Math.sin(a) * R * 0.14, R * 0.236);
        DUMMY.rotation.set(Math.PI / 2, 0, 0);
        DUMMY.updateMatrix();
        lugs.setMatrixAt(i, DUMMY.matrix);
    }

    spin.add(lugs);

    /* ===== VALVOLA E PESI DI BILANCIAMENTO ===== */

    const va = (205 * Math.PI) / 180;
    const valve = new THREE.Group();

    valve.position.set(Math.cos(va) * rimR * 0.955, Math.sin(va) * rimR * 0.955, hw * 0.72);
    valve.rotation.z = va - Math.PI / 2;
    valve.add(mesh(new THREE.CylinderGeometry(R * 0.012, R * 0.014, R * 0.07, 10), c.steel, 0, -R * 0.03, 0));
    valve.add(mesh(new THREE.CylinderGeometry(R * 0.016, R * 0.016, R * 0.03, 10), accentMat, 0, -R * 0.075, 0));
    spin.add(valve);

    const weightGeo = new THREE.BoxGeometry(R * 0.012, R * 0.07, R * 0.03);
    const weights = new THREE.InstancedMesh(weightGeo, weightMat, 4);

    [20, 28, 150, 265].forEach((deg, i) => {
        const a = (deg * Math.PI) / 180;
        const rr = rimR * 0.93 - R * 0.006;

        DUMMY.position.set(Math.cos(a) * rr, Math.sin(a) * rr, hw * 0.1);
        DUMMY.rotation.set(0, 0, a);
        DUMMY.updateMatrix();
        weights.setMatrixAt(i, DUMMY.matrix);
    });

    spin.add(weights);

    /* ===== DISCO FRENO (rotante) E PINZA (ferma) DIETRO LE RAZZE ===== */

    const discProfile = [
        new THREE.Vector2(R * 0.26, -R * 0.03),
        new THREE.Vector2(R * 0.54, -R * 0.03),
        new THREE.Vector2(R * 0.54, R * 0.03),
        new THREE.Vector2(R * 0.26, R * 0.03),
        new THREE.Vector2(R * 0.26, -R * 0.03)
    ];

    const disc = new THREE.Mesh(
        new THREE.LatheGeometry(discProfile, 72),
        new THREE.MeshStandardMaterial({ color: 0x5a5d64, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide })
    );

    disc.rotation.x = Math.PI / 2;
    disc.position.z = R * 0.03;
    spin.add(disc);

    spin.add(alongZ(mesh(new THREE.CylinderGeometry(R * 0.3, R * 0.3, R * 0.08, 40), darkMat, 0, 0, R * 0.07)));

    const caliper = new THREE.Mesh(
        new THREE.ExtrudeGeometry(sectorShape(R * 0.37, R * 0.6, (15 * Math.PI) / 180, (65 * Math.PI) / 180), {
            depth: R * 0.1,
            curveSegments: 16,
            bevelEnabled: true,
            bevelThickness: R * 0.01,
            bevelSize: R * 0.008,
            bevelSegments: 2
        }),
        accentMat
    );

    caliper.position.z = -R * 0.02;
    g.add(caliper);

    /* ===== ANIMAZIONE ===== */

    g.userData.update = (t) => {
        spin.rotation.z = -t * 3.0;
    };

    g.userData.update(0);

    return g;
}
