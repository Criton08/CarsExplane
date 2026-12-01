---
name: suoni-motore-realistici
description: Progetta e migliora suoni realistici dei motori per CarsExplane con Web Audio API (engineSound.js) - sintesi procedurale e/o registrazioni reali in sounds/auto<N>/. Usala per "suono motore", "sound", "rombo", "audio realistico", "turbo", "scoppiettii", "loop audio", "mp3 del motore".
---

# Suoni motore realistici (Web Audio API, vanilla)

Tutto vive in `engineSound.js`; `script.js` lo crea con `createEngineSound(vehicle.build, "sounds/auto<N>")` e lo guida col tasto W (scheda "Motore"). Mantieni l'API pubblica: `press()`, `release()`, `stop()`, `running`, `rpmFactor`.

## 1. Due modalità (non rompere la ricaduta)

- **Registrazioni reali** se in `sounds/auto<N>/` c'è `sounds.json` (più loop `{ rpm, on, off }` + `start`/`stop`) oppure almeno `idle.mp3` (+ opzionali `rev.mp3`, `start.mp3`, `stop.mp3`): ogni loop ha `playbackRate = giri / rpm del loop`, dissolvenza a potenza costante (cos/sin) fra i due loop più vicini e fra gas aperto/chiuso.
- **Sintesi** altrimenti, da `build` (`cyl`, `turbos`, `hybrid`). Ogni modifica deve lasciare funzionanti entrambe.

## 2. Fisica che deve tornare

- Frequenza di scoppio (4 tempi): `f = rpm / 60 * cyl / 2`. V6 a 1000 giri = 50 Hz, V12 a 9000 giri = 900 Hz.
- Carattere per frazionamento: V6 ruvido (sub-armonica forte, ordini dispari), V10 rauco e acuto (a 72° l'accensione è regolare; i V10 a 90° sono irregolari), V12 liscio e acuto (armoniche alte pulite).
- Turbo: fischio 2–7 kHz che cresce con la pressione, pressione in ritardo rispetto al gas, pop-off (rumore passa-banda ~2 kHz) al rilascio. Il turbo ATTUTISCE lo scarico: meno alte frequenze rispetto all'aspirato.
- Aspirato: risposta rapida, aspirazione (rumore filtrato) forte a gas aperto.
- Ibrido: sibilo elettrico (inverter ~300–4000 Hz) che segue la velocità, avviamento quasi silenzioso.
- Limitatore: taglio breve e ripetuto (~60–80 ms). Rilascio: scoppiettii casuali allo scarico.

## 3. Tecniche avanzate (in ordine di resa/costo)

1. **Granulare / multi-campione**: più loop registrati a giri noti (es. 1000, 3000, 5000, 7000) e crossfade fra i due vicini; `playbackRate` entro ±20% per evitare l'effetto "chipmunk". Struttura dati: `[{ rpm, buffer }]` ordinata.
2. **Carico separato**: per ogni giro, un loop "on-load" (gas aperto) e "off-load" (rilascio), miscelati con `load`.
3. **Convoluzione**: `ConvolverNode` con risposta impulsiva breve (abitacolo, galleria) generata in codice (rumore con decadimento esponenziale), mix wet 10–20%.
4. **Filtri formanti** per lo scarico: 2–3 `BiquadFilter` peaking su risonanze fisse (150–400 Hz) che danno il "corpo".
5. **Variazioni micro**: jitter di ±0.5% sui giri e di ampiezza per ciclo; nessun suono reale è perfettamente periodico.
6. **AudioWorklet** solo se serve sintesi per-ciclo (impulsi di scoppio con timing per cilindro): file separato caricato con `ctx.audioWorklet.addModule("engineWorklet.js")`, niente build.

## 4. Preparare le registrazioni

- Fonti: Freesound.org (CC0/CC-BY, citare in `sounds/CREDITS.txt`), Pixabay, BBC Sound Effects (solo uso didattico). Mai audio estratto da YouTube o da giochi.
- Audacity: tratti stabili 2–5 s, rimuovi rumore di fondo, normalizza a -1 dB, fade 5–10 ms ai bordi, punto di loop a zero-crossing. Annota a quanti giri è registrato ogni loop.
- Formato: MP3 128–192 kbps mono, ≤ ~300 KB per file (niente asset pesanti nel repo).

## 5. Regole del progetto

- Niente librerie audio (Tone.js, Howler) né npm: solo Web Audio nativo.
- `AudioContext` si avvia/riprende solo dopo un gesto utente (`press()`); caricamenti con `fetch` + `decodeAudioData`, errori silenziosi con ricaduta sulla sintesi.
- Volume master con `DynamicsCompressorNode` prima della destinazione; nessun clipping a gas aperto.
- Pulizia: `teardown()` ferma tutte le sorgenti e scollega i nodi; nessuna sorgente orfana dopo `stop()` o cambio scheda.
- Commenti in italiano, banner `/* ===== SEZIONE ===== */`, 4 spazi, virgolette doppie.

## 6. Verifica

1. `node --check engineSound.js`.
2. `python -m http.server 8000`, apri `vehicle.html?car=01` … `06`, scheda Motore, tieni premuto W.
3. Ascolta: avviamento, minimo stabile, salita fluida senza salti di timbro, limitatore, rilascio, spegnimento automatico dopo ~7 s al minimo. Con e senza file mp3.
4. Console del browser senza errori (i 404 dei file opzionali mancanti sono attesi).
