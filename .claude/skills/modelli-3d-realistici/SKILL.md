---
name: modelli-3d-realistici
description: Crea o migliora modelli 3D procedurali realistici in Three.js per CarsExplane (componenti in components/*.js, viewer in script.js, modelli .glb). Usala per "modello 3D", "componente 3D", "più realistico", "materiali", "PBR", "luci", "ombre", "dettagli meccanici", "glb", "ottimizza il 3D".
---

# Modelli 3D realistici (Three.js 0.180, vanilla)

Obiettivo: pezzi meccanici credibili, fedeli al veicolo, leggeri da renderizzare. Niente build step, niente npm: solo ES module e addon da `three/addons/`.

## 1. Prima di modellare

1. Leggi il veicolo in `script.js` (`vehicles[id].build`: `cyl`, `bank`, `turbos`, `hybrid`, `gears`, `trans`, `spokes`, `accent`). Il modello DEVE dipendere da questi parametri: un V12 ha 12 cilindri, 60° di bancata, ecc.
2. Leggi `components/common.js` e riusa gli helper: `mat`, `mesh`, `bar`, `spring`, `pipe`, `alongX`, `alongZ`, `palette`. Non duplicarli.
3. Ogni builder esporta `buildXxx(p)` e restituisce un `THREE.Group`. Registrazione in `components3d.js` (`buildComponent`), che passa tutto a `applyRealism` (`components/realism.js`).
4. Cerca riferimenti reali (sezioni, esplosi, schemi tecnici) e annota proporzioni in metri. Lavora in scala coerente col resto del componente.

## 2. Geometria: regole di realismo

- **Niente spigoli vivi**: `RoundedBoxGeometry` per i blocchi, raccordi (`TorusGeometry` parziale) fra tubi e flange. `applyRealism` smussa già i box: non rifarlo a mano.
- **Profili veri con `LatheGeometry`** (pistoni, dischi, mozzi, pulegge, bulloni) e **`ExtrudeGeometry` con `bevelEnabled`** (staffe, bielle, carter). `TubeGeometry` su `CatmullRomCurve3` per tubi, cavi, collettori.
- **Dettagli che vendono il realismo**: bulloni sulle flange (ripetuti in cerchio), nervature di rinforzo, alette di raffreddamento, fascette sui tubi, connettori sui cavi, scritte/targhette come piccoli piani in rilievo.
- **Gerarchia logica**: un `Group` per sottoassieme (testata, albero, turbo), con pivot nel centro di rotazione reale, così animazioni ed esploso funzionano.
- **Esploso**: salva in `userData` la posizione di montaggio e la direzione di uscita; non calcolarla dal bounding box.
- Densità poligonale: segmenti radiali 24–48 per pezzi grandi visibili, 8–12 per bulloni e minuterie. Sotto ~150k triangoli per componente.

## 3. Materiali (PBR fisico)

- Metalli veri: `metalness: 1`, varia solo `roughness` (acciaio lavorato 0.25–0.35, ghisa 0.55–0.7, alluminio fuso 0.45–0.6, cromo 0.05–0.12). Dielettrici (plastica, gomma, vernice): `metalness: 0`.
- Vernice/carbonio: `MeshPhysicalMaterial` con `clearcoat: 1`, `clearcoatRoughness` 0.03–0.1. Carbonio: trama procedurale o anisotropia (`anisotropy`, `anisotropyRotation`).
- Vetro/trasparenti: `transmission` + `thickness` + `ior: 1.5`, `depthWrite: false` solo se servono sovrapposizioni.
- Sporco e usura: variazioni di `roughness` e colore leggere, mai texture "sporche" piatte. Usa i profili di `realism.js` (`polished`, `machined`, `cast`, `paint`, `plastic`, `rubber`) invece di nuovi shader.
- Colore d'accento dell'auto: `palette(p)` / `build.accent`, solo su pochi pezzi (coperchi, pinze, scritte).
- **Condividi i materiali** fra mesh (un oggetto `M = { ... }` per builder): meno draw call, highlight più semplice.

## 4. Luce e render

- Ambiente: `PMREMGenerator` + `RoomEnvironment` (già in `script.js`); riflessi credibili contano più delle luci dirette.
- `ACESFilmicToneMapping`, `SRGBColorSpace`, esposizione 1.0–1.15. Una luce chiave con ombre `PCFSoftShadowMap` + luce di riempimento debole. Ombra di contatto sotto il pezzo (piano con `ShadowMaterial` o texture radiale).
- Non accendere `shadowMap` sul viewer principale se non serve (è spento per prestazioni).

## 5. Vincoli del progetto (obbligatori)

- **Highlight**: il materiale originale va in `object.userData.originalMaterial` e viene ripristinato al reset. Non rompere questo meccanismo; se cloni materiali, salva l'originale prima.
- Non rinominare mesh dei `.glb` usate da `script.js`. Prima di sostituire un `.glb` controlla dimensione (`ls -la models/`) e nomi mesh.
- Per `.glb` nuovi: comprimi con Draco/meshopt solo se carichi anche `DRACOLoader`/`MeshoptDecoder` dalla stessa versione `three@0.180.0` della importmap. Texture ≤ 2048 px, preferibilmente KTX2.
- Commenti e banner in italiano (`/* ===== SEZIONE ===== */`), 4 spazi, virgolette doppie, punto e virgola.

## 6. Verifica

1. `node --check components/<file>.js`.
2. `python -m http.server 8000` e apri `http://localhost:8000/vehicle.html?car=01` … `06`: il pezzo deve cambiare con i parametri di ogni auto.
3. Controlla: niente z-fighting, niente pezzi che si compenetrano, highlight e reset funzionanti, esploso coerente, FPS fluidi (`renderer.info.render.triangles` per il conteggio).
4. Se possibile usa la skill `run` o il browser per uno screenshot prima/dopo.
