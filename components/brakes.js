import * as THREE from "three";
import { mat, mesh, pipe, alongZ, palette } from "./common.js";

/* =========================================================
   FRENI
   Asse del disco lungo Z (z positivo = lato esterno, verso la ruota).
   Disco carboceramico ventilato, campana flottante, pinza monoblocco
   a 6 pistoni, pastiglie, tubi flessibili, convogliatore aria.
   ========================================================= */

const DUMMY = new THREE.Object3D();

/* ===== HELPER ===== */

/* Settore anulare nel piano XY */

function sectorShape(r0, r1, a0, a1) {
    const s = new THREE.Shape();

    s.absarc(0, 0, r1, a0, a1, false);
    s.absarc(0, 0, r0, a1, a0, true);
    s.closePath();

    return s;
}

/* Estrusione con smusso opzionale; lo smusso sporge di bt per lato */

function extrude(shape, depth, bt = 0) {
    return new THREE.ExtrudeGeometry(shape, {
        depth,
        curveSegments: 24,
        bevelEnabled: bt > 0,
        bevelThickness: bt,
        bevelSize: bt * 0.75,
        bevelSegments: 3
    });
}

/* Tronco di cono tra due punti */

function cone(a, b, r0, r1, material, seg = 16) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, dir.length(), seg), material);

    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());

    return m;
}

/* Etichetta su canvas (solo in browser) */

function labelTexture(text) {
    if (typeof document === "undefined") {
        return null;
    }

    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 128;

    const ctx = cv.getContext("2d");

    ctx.fillStyle = "#f4f4f4";
    ctx.font = "bold 70px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 68);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    return tex;
}

/* ===== COSTRUZIONE ===== */

export function buildBrakes(p) {

    p = p || {};

    const c = palette(p);
    const g = new THREE.Group();
    const rot = new THREE.Group();

    g.add(rot);

    const OUT = 1.15;
    const IN = 0.66;

    /* ===== MATERIALI ===== */

    const discMat = new THREE.MeshStandardMaterial({
        color: 0x2d2f35,
        metalness: 0.65,
        roughness: 0.36,
        emissive: 0xff5a10,
        emissiveIntensity: 0
    });

    const caliperMat = new THREE.MeshPhysicalMaterial({
        color: p.accent,
        metalness: 0.35,
        roughness: 0.38,
        clearcoat: 1,
        clearcoatRoughness: 0.12
    });

    const carbonMat = new THREE.MeshPhysicalMaterial({
        color: 0x16181c,
        metalness: 0.5,
        roughness: 0.35,
        clearcoat: 0.8,
        clearcoatRoughness: 0.2
    });

    const bellMat = mat(0x3a3d44, 0.85, 0.35);
    const steelMat = c.steel;
    const darkMat = mat(0x0c0d0f, 0.3, 0.7);
    const frictionMat = mat(0x2b2623, 0.05, 0.92);
    const backingMat = mat(0x6d7077, 0.8, 0.45);
    const hoseMat = mat(0x9fa3ab, 0.7, 0.5);
    const pistonMat = mat(0xd5d8de, 0.9, 0.2);
    const rubberMat = c.rubber;
    const redMat = mat(0xc41e1e, 0.2, 0.5);

    /* ===== DISCO: DUE PISTE FORATE ===== */

    const ringShape = new THREE.Shape();

    ringShape.absarc(0, 0, OUT, 0, Math.PI * 2, false);

    const bore = new THREE.Path();

    bore.absarc(0, 0, IN, 0, Math.PI * 2, true);
    ringShape.holes.push(bore);

    for (let i = 0; i < 36; i++) {
        [0.8, 1.0].forEach((rr, k) => {
            const a = ((i + k * 0.5) / 36) * Math.PI * 2;
            const h = new THREE.Path();

            h.absarc(Math.cos(a) * rr, Math.sin(a) * rr, 0.028, 0, Math.PI * 2, true);
            ringShape.holes.push(h);
        });
    }

    const ringGeo = new THREE.ExtrudeGeometry(ringShape, {
        depth: 0.04,
        bevelEnabled: false,
        curveSegments: 24
    });

    rot.add(mesh(ringGeo, discMat, 0, 0, 0.05));
    rot.add(mesh(ringGeo, discMat, 0, 0, -0.09));

    /* Scanalature sulle due piste */

    const slotGeo = new THREE.BoxGeometry(0.16, 0.014, 0.003);
    const slots = new THREE.InstancedMesh(slotGeo, darkMat, 72);

    for (let i = 0; i < 36; i++) {
        const a = ((i + 0.25) / 36) * Math.PI * 2;

        [0.0905, -0.0905].forEach((z, k) => {
            DUMMY.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.9, z);
            DUMMY.rotation.set(0, 0, a + 0.35);
            DUMMY.updateMatrix();
            slots.setMatrixAt(i * 2 + k, DUMMY.matrix);
        });
    }

    rot.add(slots);

    /* Canali di ventilazione radiali curvi tra le due piste */

    const vaneGeo = new THREE.BoxGeometry(0.46, 0.024, 0.1);
    const vanes = new THREE.InstancedMesh(vaneGeo, discMat, 54);

    for (let i = 0; i < 54; i++) {
        const a = (i / 54) * Math.PI * 2;

        DUMMY.position.set(Math.cos(a) * 0.89, Math.sin(a) * 0.89, 0);
        DUMMY.rotation.set(0, 0, a + 0.5);
        DUMMY.updateMatrix();
        vanes.setMatrixAt(i, DUMMY.matrix);
    }

    rot.add(vanes);

    /* ===== CAMPANA IN ALLUMINIO FLOTTANTE ===== */

    const bellProfile = [
        new THREE.Vector2(0.64, -0.05),
        new THREE.Vector2(0.64, 0.02),
        new THREE.Vector2(0.595, 0.04),
        new THREE.Vector2(0.575, 0.17),
        new THREE.Vector2(0.54, 0.2),
        new THREE.Vector2(0.14, 0.2)
    ];

    const bell = alongZ(new THREE.Mesh(
        new THREE.LatheGeometry(bellProfile, 72),
        new THREE.MeshStandardMaterial({
            color: 0x3a3d44, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide
        })
    ));

    rot.add(bell);

    /* Bulloncini di collegamento (campana flottante) */

    const boltGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.2, 10);
    const bolts = new THREE.InstancedMesh(boltGeo, steelMat, 12);

    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;

        DUMMY.position.set(Math.cos(a) * 0.625, Math.sin(a) * 0.625, 0.02);
        DUMMY.rotation.set(Math.PI / 2, 0, 0);
        DUMMY.updateMatrix();
        bolts.setMatrixAt(i, DUMMY.matrix);
    }

    rot.add(bolts);

    /* Nervature sulla campana */

    const ribGeo = new THREE.BoxGeometry(0.3, 0.035, 0.012);
    const ribs = new THREE.InstancedMesh(ribGeo, bellMat, 10);

    for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;

        DUMMY.position.set(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.205);
        DUMMY.rotation.set(0, 0, a);
        DUMMY.updateMatrix();
        ribs.setMatrixAt(i, DUMMY.matrix);
    }

    rot.add(ribs);

    /* ===== MOZZO, PRIGIONIERI E DADI ===== */

    rot.add(alongZ(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 40), c.dark, 0, 0, 0.225)));
    rot.add(alongZ(mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.09, 32), steelMat, 0, 0, 0.29)));
    rot.add(alongZ(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 20), darkMat, 0, 0, 0.3)));

    const studGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10);
    const nutGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.07, 6);
    const studs = new THREE.InstancedMesh(studGeo, steelMat, 5);
    const nuts = new THREE.InstancedMesh(nutGeo, steelMat, 5);

    for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        const x = Math.cos(a) * 0.27;
        const y = Math.sin(a) * 0.27;

        DUMMY.position.set(x, y, 0.38);
        DUMMY.rotation.set(Math.PI / 2, 0, 0);
        DUMMY.updateMatrix();
        studs.setMatrixAt(i, DUMMY.matrix);

        DUMMY.position.set(x, y, 0.3);
        DUMMY.updateMatrix();
        nuts.setMatrixAt(i, DUMMY.matrix);
    }

    rot.add(studs);
    rot.add(nuts);

    /* ===== PARAPOLVERE E CONVOGLIATORE ARIA ===== */

    const shield = mesh(
        extrude(sectorShape(0.42, 1.1, 2.2, Math.PI * 2 + 0.95), 0.012, 0.006),
        c.dark,
        0, 0, -0.15
    );

    g.add(shield);

    g.add(mesh(
        extrude(sectorShape(1.05, 1.1, 2.2, Math.PI * 2 + 0.95), 0.06, 0.006),
        c.dark,
        0, 0, -0.18
    ));

    const ductA = new THREE.Vector3(-1.5, -1.35, -0.7);
    const ductB = new THREE.Vector3(-0.95, -0.85, -0.3);

    g.add(cone(ductA, ductB, 0.23, 0.13, carbonMat, 20));
    g.add(pipe(
        [[-0.95, -0.85, -0.3], [-0.8, -0.7, -0.22], [-0.7, -0.62, -0.17]],
        0.12,
        carbonMat
    ));

    /* ===== PINZA MONOBLOCCO A 6 PISTONI ===== */

    const A0 = (52 * Math.PI) / 180;
    const A1 = (128 * Math.PI) / 180;

    const halfOut = mesh(extrude(sectorShape(0.64, 1.2, A0, A1), 0.17, 0.02), caliperMat, 0, 0, 0.27);
    const halfIn = mesh(extrude(sectorShape(0.64, 1.2, A0, A1), 0.17, 0.02), caliperMat, 0, 0, -0.44);

    g.add(halfOut);
    g.add(halfIn);

    /* Ponti sopra il disco: due ai lati e uno centrale */

    [[52, 68], [112, 128], [84, 96]].forEach((span) => {
        const a0 = (span[0] * Math.PI) / 180;
        const a1 = (span[1] * Math.PI) / 180;

        g.add(mesh(extrude(sectorShape(1.1, 1.26, a0, a1), 0.86, 0.02), caliperMat, 0, 0, -0.43));
    });

    /* Nervature di rinforzo tra i ponti */

    [76, 104].forEach((deg) => {
        const a = (deg * Math.PI) / 180;
        const rib = mesh(new THREE.BoxGeometry(0.1, 0.05, 0.9), caliperMat, Math.cos(a) * 1.22, Math.sin(a) * 1.22, 0);

        rib.rotation.z = a - Math.PI / 2;
        g.add(rib);
    });

    /* Targhetta e logo sulla faccia esterna */

    g.add(mesh(new THREE.BoxGeometry(0.66, 0.17, 0.012), carbonMat, 0, 0.88, 0.466));

    const tex = labelTexture("VA 6-PISTON");

    if (tex) {
        const decal = new THREE.Mesh(
            new THREE.PlaneGeometry(0.6, 0.15),
            new THREE.MeshBasicMaterial({ map: tex, transparent: true })
        );

        decal.position.set(0, 0.88, 0.4735);
        g.add(decal);
    }

    /* Rilievi: due linee e viti di fissaggio */

    [0.77, 1.0].forEach((rr) => {
        const a = Math.PI / 2;

        g.add(mesh(new THREE.BoxGeometry(0.72, 0.014, 0.01), c.steel, Math.cos(a) * 0, rr, 0.466));
    });

    [58, 122].forEach((deg) => {
        const a = (deg * Math.PI) / 180;

        g.add(alongZ(mesh(
            new THREE.CylinderGeometry(0.04, 0.04, 0.02, 6),
            steelMat,
            Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0.47
        )));
    });

    /* ===== PISTONI (3 + 3) ===== */

    const pistons = [];
    const pistonRadii = [0.075, 0.095, 0.115];
    const pistonAngles = [68, 90, 112];
    const bootGeos = pistonRadii.map((r) => new THREE.TorusGeometry(r + 0.004, 0.012, 8, 20));

    pistonRadii.forEach((pr, i) => {
        const a = (pistonAngles[i] * Math.PI) / 180;
        const x = Math.cos(a) * 0.92;
        const y = Math.sin(a) * 0.92;
        const geo = new THREE.CylinderGeometry(pr, pr, 0.1, 24);

        [1, -1].forEach((dir) => {
            const baseZ = dir * 0.2;
            const pst = alongZ(mesh(geo, pistonMat, x, y, baseZ));

            pst.userData.baseZ = baseZ;
            pst.userData.dir = dir;
            pistons.push(pst);
            g.add(pst);

            g.add(mesh(bootGeos[i], rubberMat, x, y, dir * 0.25));
        });
    });

    /* ===== PASTIGLIE ===== */

    const padShape = sectorShape(0.76, 1.1, (60 * Math.PI) / 180, (120 * Math.PI) / 180);
    const padFric = extrude(padShape, 0.055);
    const padBack = extrude(padShape, 0.03);

    g.add(mesh(padFric, frictionMat, 0, 0, 0.092));
    g.add(mesh(padBack, backingMat, 0, 0, 0.147));
    g.add(mesh(padFric, frictionMat, 0, 0, -0.147));
    g.add(mesh(padBack, backingMat, 0, 0, -0.177));

    /* ===== VITI DI SPURGO ===== */

    [70, 110].forEach((deg) => {
        const a = (deg * Math.PI) / 180;
        const bx = Math.cos(a) * 1.3;
        const by = Math.sin(a) * 1.3;
        const screw = new THREE.Group();

        screw.position.set(bx, by, 0.34);
        screw.rotation.z = a - Math.PI / 2;
        screw.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.09, 6), steelMat, 0, 0, 0));
        screw.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 12), redMat, 0, 0.07, 0));
        g.add(screw);
    });

    /* ===== TUBO FRENO FLESSIBILE CON RACCORDI ===== */

    const fitting = new THREE.Vector3(-0.67, 1.08, -0.35);

    g.add(alongZ(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 6), steelMat, fitting.x, fitting.y, fitting.z)));
    g.add(mesh(new THREE.TorusGeometry(0.052, 0.018, 8, 20), steelMat, fitting.x, fitting.y, fitting.z));

    g.add(pipe(
        [
            [-0.67, 1.08, -0.35],
            [-0.78, 1.3, -0.4],
            [-1.0, 1.55, -0.55],
            [-1.4, 1.7, -0.65],
            [-1.9, 1.55, -0.72]
        ],
        0.04,
        hoseMat
    ));

    g.add(cone(
        new THREE.Vector3(-0.7, 1.15, -0.36),
        new THREE.Vector3(-0.77, 1.3, -0.4),
        0.05, 0.05, steelMat, 12
    ));
    g.add(cone(
        new THREE.Vector3(-1.75, 1.6, -0.7),
        new THREE.Vector3(-1.9, 1.55, -0.72),
        0.05, 0.062, steelMat, 12
    ));

    /* ===== ANIMAZIONE ===== */

    g.userData.update = (t) => {
        rot.rotation.z = -t * 2.4;

        const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 1.4), 4);

        discMat.emissiveIntensity = pulse * 0.8;

        for (let i = 0; i < pistons.length; i++) {
            const pst = pistons[i];

            pst.position.z = pst.userData.baseZ + pst.userData.dir * 0.006 * (1 - pulse);
        }
    };

    g.userData.update(0);

    return g;
}
