import * as THREE from "three";

/* =========================================================
   UTILITY
   ========================================================= */

/* MeshPhysicalMaterial: permette il trasparente (clearcoat) sulle parti verniciate, vedi realism.js */

export function mat(color, metalness = 0.45, roughness = 0.45, extra = {}) {
    return new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...extra });
}

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    return m;
}

/* Cilindro tra due punti */

export function bar(a, b, radius, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, dir.length(), 24),
        material
    );

    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());

    return m;
}

/* Molla elicoidale tra due punti */

export function spring(a, b, radius, turns, tube, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const length = dir.length();

    dir.normalize();

    const ref = Math.abs(dir.y) > 0.9
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0);

    const u = ref.clone().cross(dir).normalize();
    const v = dir.clone().cross(u).normalize();

    const points = [];
    const steps = turns * 18;

    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const angle = t * turns * Math.PI * 2;

        points.push(
            a.clone()
                .addScaledVector(dir, length * t)
                .addScaledVector(u, Math.cos(angle) * radius)
                .addScaledVector(v, Math.sin(angle) * radius)
        );
    }

    const curve = new THREE.CatmullRomCurve3(points);

    return new THREE.Mesh(
        new THREE.TubeGeometry(curve, steps * 2, tube, 12, false),
        material
    );
}

/* Tubo che segue una serie di punti */

export function pipe(points, radius, material) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));

    return new THREE.Mesh(
        new THREE.TubeGeometry(curve, 64, radius, 14, false),
        material
    );
}

/* Dischi con asse lungo X */

export function alongX(m) {
    m.rotation.z = Math.PI / 2;
    return m;
}

/* Dischi con asse lungo Z */

export function alongZ(m) {
    m.rotation.x = Math.PI / 2;
    return m;
}

export function palette(p) {
    return {
        alu: mat(0x8f949c, 0.55, 0.4),
        dark: mat(0x1c1e23, 0.4, 0.55),
        steel: mat(0xc3c6cc, 0.75, 0.3),
        rubber: mat(0x15161a, 0.1, 0.9),
        accent: mat(p.accent, 0.35, 0.4),
        orange: mat(0xff6a00, 0.3, 0.45)
    };
}
