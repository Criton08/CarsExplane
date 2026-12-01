import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/* =========================================================
   REALISMO DEI MATERIALI
   Passata applicata a ogni componente costruito:
   - valori fisici (metalli veri a metalness 1, dielettrici a 0)
   - vernice con trasparente (clearcoat) sulle parti colorate
   - micro-superficie procedurale nello shader: grana di fusione,
     lavorazione meccanica, buccia d'arancia, gomma, aloni di rugosità
   - spigoli smussati sui parallelepipedi (nessun pezzo reale ha spigoli vivi)
   - ombre proiettate e ricevute
   Il rumore è calcolato nello spazio della mesh (scalato in unità
   reali), quindi resta solidale ai pezzi che ruotano.
   ========================================================= */

/* ===== PROFILI DI SUPERFICIE =====
   freq: periodo della grana rispetto alla dimensione del pezzo
   slope: pendenza del rilievo (intensità del bump)
   rough: variazione relativa della rugosità (aloni, usura) */

const PROFILES = {
    polished: { freq: 90,  slope: 0.015, rough: 0.35 },
    machined: { freq: 140, slope: 0.04,  rough: 0.3 },
    cast:     { freq: 200, slope: 0.06,  rough: 0.25 },
    paint:    { freq: 45,  slope: 0.02,  rough: 0.2 },
    plastic:  { freq: 160, slope: 0.05,  rough: 0.2 },
    rubber:   { freq: 220, slope: 0.05,  rough: 0.15 }
};

/* ===== SHADER ===== */

const NOISE_GLSL = /* glsl */ `
uniform float uRlFreq;
uniform float uRlSlope;
uniform float uRlRough;
varying vec3 vRlPos;

float rlHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float rlNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
        mix(mix(rlHash(i + vec3(0, 0, 0)), rlHash(i + vec3(1, 0, 0)), f.x),
            mix(rlHash(i + vec3(0, 1, 0)), rlHash(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(rlHash(i + vec3(0, 0, 1)), rlHash(i + vec3(1, 0, 1)), f.x),
            mix(rlHash(i + vec3(0, 1, 1)), rlHash(i + vec3(1, 1, 1)), f.x), f.y),
        f.z
    );
}

float rlFbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;

    for (int i = 0; i < 3; i++) {
        v += a * rlNoise(p);
        p = p * 2.03 + vec3(1.7, 9.2, 3.1);
        a *= 0.5;
    }

    return v;
}
`;

const VERTEX_PARS = /* glsl */ `
varying vec3 vRlPos;
`;

/* Posizione nello spazio della mesh, con la scala di istanza e del modello */

const VERTEX_MAIN = /* glsl */ `
vec4 rlP = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
    rlP = instanceMatrix * rlP;
#endif
vRlPos = rlP.xyz * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
`;

/* Aloni di rugosità a bassa frequenza */

const ROUGH_MAIN = /* glsl */ `
float rlSmudge = rlFbm(vRlPos * uRlFreq * 0.06);
roughnessFactor = clamp(roughnessFactor * (1.0 + uRlRough * (rlSmudge - 0.5) * 2.0), 0.04, 1.0);
`;

/* Micro-rilievo: gradiente del rumore proiettato sulla superficie (Mikkelsen) */

const NORMAL_MAIN = /* glsl */ `
{
    vec3 rlQ = vRlPos * uRlFreq;
    float rlH = rlFbm(rlQ) / uRlFreq * uRlSlope;
    float rlFade = 1.0 - smoothstep(0.35, 0.9, length(fwidth(rlQ)));

    vec3 rlDpx = dFdx(-vViewPosition);
    vec3 rlDpy = dFdy(-vViewPosition);
    vec3 rlR1 = cross(rlDpy, normal);
    vec3 rlR2 = cross(normal, rlDpx);
    float rlDet = dot(rlDpx, rlR1) * faceDirection;
    vec3 rlGrad = sign(rlDet) * (dFdx(rlH) * rlR1 + dFdy(rlH) * rlR2) * rlFade;

    if (abs(rlDet) > 1e-12) {
        normal = normalize(abs(rlDet) * normal - rlGrad);
    }
}
`;

function patchShader(material, profile, size) {

    const uniforms = {
        uRlFreq: { value: profile.freq / size },
        uRlSlope: { value: profile.slope },
        uRlRough: { value: profile.rough }
    };

    material.onBeforeCompile = (shader) => {

        Object.assign(shader.uniforms, uniforms);

        shader.vertexShader = shader.vertexShader
            .replace("#include <common>", "#include <common>\n" + VERTEX_PARS)
            .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + VERTEX_MAIN);

        shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\n" + NOISE_GLSL)
            .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n" + ROUGH_MAIN)
            .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + NORMAL_MAIN);
    };

    /* Stesso programma per tutti i materiali con la patch: i valori passano dalle uniform */

    material.customProgramCacheKey = () => "va-realism";
    material.needsUpdate = true;
}

/* ===== CLASSIFICAZIONE ===== */

const HSL = { h: 0, s: 0, l: 0 };

function classify(material) {

    const color = material.color;
    const lum = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;

    color.getHSL(HSL);

    const saturated = HSL.s > 0.35 && HSL.l > 0.08;
    const hasInstanceTint = lum > 0.95;

    /* Metallo: metalness alta e colore neutro. Base color fisica dei metalli (F0) chiara */

    if (material.metalness >= 0.5 && !saturated && !hasInstanceTint) {

        material.metalness = 1;

        /* Metallo chiaro (alluminio, acciaio) o brunito: mai sotto una riflettanza credibile */

        if (lum > 0.1 && lum < 0.5) {
            color.multiplyScalar(Math.min(0.55 / lum, 1.8));
        } else if (lum <= 0.1) {
            color.multiplyScalar(0.16 / Math.max(lum, 0.01));
            material.roughness = Math.max(material.roughness, 0.42);
        }

        if (material.roughness <= 0.22) return PROFILES.polished;
        if (material.roughness >= 0.38) return PROFILES.cast;

        return PROFILES.machined;
    }

    /* Dielettrici: plastica, vernice, gomma */

    if (!hasInstanceTint) material.metalness = 0;

    if (material.roughness >= 0.8) return PROFILES.rubber;

    if (saturated && material.roughness < 0.6) {

        if (material.isMeshPhysicalMaterial) {
            material.clearcoat = 1;
            material.clearcoatRoughness = 0.06;
            material.roughness = Math.max(material.roughness, 0.42);
        }

        return PROFILES.paint;
    }

    return PROFILES.plastic;
}

/* ===== SPIGOLI SMUSSATI =====
   Sostituisce BoxGeometry con RoundedBoxGeometry delle stesse misure.
   Esclusi i cubi uguali sui tre lati (cubi unitari scalati dalla matrice
   d'istanza: lo smusso verrebbe stirato) e le mesh con scala non uniforme. */

function roundedFor(geometry, cache) {

    if (cache.has(geometry)) return cache.get(geometry);

    const prm = geometry.parameters;
    const minSide = Math.min(prm.width, prm.height, prm.depth);
    const rounded = new RoundedBoxGeometry(prm.width, prm.height, prm.depth, 2, minSide * 0.22);

    cache.set(geometry, rounded);

    return rounded;
}

function isUniform(scale) {
    return Math.abs(scale.x - scale.y) < 1e-4 && Math.abs(scale.y - scale.z) < 1e-4;
}

function softenEdges(object, cache) {

    const geometry = object.geometry;

    if (!geometry || geometry.type !== "BoxGeometry" || !geometry.parameters) return;

    const prm = geometry.parameters;

    if (prm.width === prm.height && prm.height === prm.depth) return;
    if (!isUniform(object.scale)) return;

    object.geometry = roundedFor(geometry, cache);
}

/* ===== FUNZIONE PUBBLICA ===== */

export function applyRealism(root) {

    if (!root) return root;

    const box = new THREE.Box3().setFromObject(root);
    const size = Math.max(box.getSize(new THREE.Vector3()).length(), 0.01);
    const done = new Set();
    const roundedCache = new Map();

    root.traverse((object) => {

        if (!object.isMesh) return;

        softenEdges(object, roundedCache);

        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const solid = materials.every((m) => m && !m.transparent);

        object.castShadow = solid;
        object.receiveShadow = true;

        materials.forEach((m) => {

            if (!m || done.has(m)) return;

            done.add(m);

            if (!m.isMeshStandardMaterial || m.transparent || m.userData.vaRealism) return;

            m.userData.vaRealism = true;
            patchShader(m, classify(m), size);
        });
    });

    return root;
}
