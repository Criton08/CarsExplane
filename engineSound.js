/* =========================================================
   SUONO MOTORE (Web Audio API)
   Due modalità:
   1. REGISTRAZIONI REALI, se in soundDir ci sono file audio
      (vedi "AUDIO REALE" più sotto): più loop a giri diversi,
      con gas aperto/chiuso, mescolati in base a giri e carico.
   2. SINTESI, altrimenti: il suono è generato dai dati
      dell'auto (vehicles[id].build):
      - cyl: numero di cilindri (frequenza di scoppio e timbro)
      - turbos: fischio, pop-off e scarico più ovattato
      - hybrid: sibilo dei motori elettrici
   Uso: press() = avvio + gas, release() = gas chiuso, stop() = spegnimento.
   ========================================================= */

/* ===== PROFILO DEL MOTORE ===== */

/* Armoniche (ampiezza dei multipli della frequenza di scoppio):
   pochi cilindri = suono più ruvido, V12 = suono più pulito e acuto */

const HARMONICS = {
    6:  [1, 0.75, 0.55, 0.4, 0.3, 0.22, 0.15, 0.1, 0.07],
    /* V10 72° (Lexus LFA): scoppi regolari, spettro lungo e acuto */
    10: [1, 0.8, 0.55, 0.5, 0.32, 0.3, 0.2, 0.17, 0.12, 0.1, 0.07, 0.05],
    12: [1, 0.6, 0.32, 0.22, 0.14, 0.1, 0.06]
};

/* Risonanze dello scarico (formanti): [frequenza Hz, Q, guadagno dB].
   Danno il "corpo" tipico di ogni architettura */

const FORMANTS = {
    turbo: [[170, 1.6, 5], [480, 2, 4], [1300, 2.5, 2]],
    10:    [[240, 1.5, 3], [700, 2, 4], [1600, 2.2, 6], [3200, 3, 4]],
    12:    [[290, 1.6, 4], [850, 2, 5], [2400, 2.5, 5]]
};

/* Equalizzazione finale (dB) a 1/3 d'ottava, da 125 Hz a 8 kHz.
   È la risposta fissa di scarico e carrozzeria (non segue i giri):
   tarata confrontando lo spettro a pieno gas e alti giri con quello di
   registrazioni reali (V12, V10, V6 da Freesound), perché ogni banda
   cada dentro la fascia minimo-massimo delle registrazioni */

const EQ_BANDS = [125, 157, 198, 250, 315, 397, 500, 630, 794, 1000, 1260, 1587, 2000, 2520, 3175, 4000, 5040, 6350, 8000];
const EQ_Q = 2.2;

const EQ_GAINS = {
    v6turbo:  [-0.9, -10, -5.5, 2.3, -1.8, -0.6, 1, -1.9, 0.5, -3.9, 0.7, 1.9, -1.2, -2.2, 0.1, 0.2, 1.9, 6.4, 10],
    v12turbo: [0.5, -0.9, 0.1, 0.9, -1.4, 1.8, 1, -6, 7.3, 0.2, -4.6, -0.3, -2.3, -1.9, -1.2, -0.8, 1.7, 6.6, 10],
    v10:      [3, 3, 3.7, 1.5, -1.8, 3.6, 4.8, -2.8, 2.3, 1.3, -1.5, -1.3, -2.7, -2.3, -3.2, -4.1, -4.2, -1.2, 0.8],
    v12:      [2.8, 2.2, 3.9, 1.4, 1.3, 0.1, 4.7, 6.3, -5.1, -2.7, 2.6, -0.7, -1.8, -4.3, -2.8, -3, -3.2, -1.3, 2.6]
};

function profileFor(build) {

    const b = build || {};
    const cyl = b.cyl || 6;
    const turbo = (b.turbos || 0) > 0;
    const hybrid = Boolean(b.hybrid);

    /* V10 aspirato (Lexus LFA, 1LR-GUE): urlo acuto in stile F1,
       aspirazione accordata con Yamaha, giri che salgono in un lampo */
    const v10na = cyl === 10 && !turbo;

    let redline;

    if (turbo) {
        redline = cyl >= 12 ? 6800 : 7800;
    } else {
        redline = cyl === 10 ? 9000 : 9500;
    }

    /* Cambio: velocità a fondo scala della 1ª = 22% della massima,
       rapporti in progressione geometrica fino all'ultima marcia */

    const gears = b.gears || 7;
    const vmax = b.vmax || 320;
    const v1 = vmax * 0.22;
    const q = Math.pow((vmax * 1.03) / v1, 1 / Math.max(gears - 1, 1));
    const accel = hybrid ? 48 : 44;          /* spinta massima in 1ª (km/h al secondo) */
    const tqTop = turbo ? 0.88 : 0.97;      /* coppia relativa vicino al limitatore */

    return {
        cyl,
        turbo,
        hybrid,
        idle: cyl >= 12 ? 950 : 1000,
        redline,

        gears,
        vmax,
        v1,
        q,
        accel,

        /* Resistenza aerodinamica tarata perché in ultima la spinta
           si annulli proprio alla velocità massima */
        drag: (accel * tqTop * (v1 / (vmax * 1.03)) - 1.5) / (vmax * vmax),

        /* Giri di stacco frizione in partenza */
        launch: turbo ? 3200 : 4000,

        /* Durata della cambiata (s): doppia frizione rapidissima, manuale lenta */
        shiftTime: b.trans === "dct" ? 0.1 : b.trans === "manual" ? 0.35 : 0.22,
        harmonics: HARMONICS[cyl >= 12 ? 12 : cyl >= 10 ? 10 : 6],
        formants: turbo ? FORMANTS.turbo : FORMANTS[cyl >= 12 ? 12 : 10],
        eq: EQ_GAINS[turbo ? (cyl >= 12 ? "v12turbo" : "v6turbo") : (cyl >= 12 ? "v12" : "v10")],

        /* Rombo sotto la frequenza di scoppio: forte sui V6, quasi assente sui V12 */
        sub: cyl >= 12 ? 0.12 : cyl >= 10 ? 0.16 : 0.55,

        /* Corpo: ordini bassi di rotazione (giri/60 e multipli), cioè squilibri
           fra i cilindri. Poco: come toni puri rifarebbe lo spettro "a pettine",
           i bassi veri li dà soprattutto il rombo (rumore che pulsa a ogni ciclo) */
        body: cyl >= 12 ? 0.074 : cyl >= 10 ? 0.063 : 0.053,

        /* Rombo: rumore grave modulato dal ciclo motore. Riempie i vuoti fra
           le armoniche come nelle registrazioni reali, dove lo spettro è continuo */
        rumble: 1.2,

        /* Ordini del ciclo (multipli di giri/120): ogni cilindro scoppia un po'
           diverso dagli altri, così compare energia fra un'armonica e l'altra.
           Ampiezze pseudo-casuali ma fisse per architettura */
        orders: Array.from({ length: cyl }, (_, i) =>
            (0.35 + 0.65 * Math.abs(Math.sin((i + 1) * 12.9898 + cyl * 78.233))) / (1 + i * 0.12)),

        /* Irregolarità fra un ciclo e l'altro (cilindri mai identici):
           si sente come "borbottio" al minimo, più marcata con pochi cilindri */
        lumpy: cyl >= 12 ? 0.12 : cyl >= 10 ? 0.25 : 0.38,

        /* Il turbo frena i gas di scarico: meno alte frequenze */
        bright: turbo ? 0.55 : v10na ? 1.2 : 1,

        /* Aspirazione: si sente molto sugli aspirati a gas aperto */
        intake: turbo ? 0.16 : v10na ? 0.5 : 0.4,

        /* Saturazione: meno spinta sul V10 per un urlo pulito, non "fuzz" */
        drive: v10na ? 0.7 : 1,

        /* Urlo ad alti giri (armoniche 2ª-4ª della frequenza di scoppio
           che crescono con giri e gas): 0 = assente */
        scream: v10na ? 0.32 : 0,

        /* Raschio: rumore di combustione modulato da ogni scoppio, la "grana"
           dello scarico a gas aperto. Su tutti i motori, più forte sul V10 */
        rasp: v10na ? 0.3 : turbo ? 0.24 : 0.33,

        /* Prontezza: gli aspirati salgono e scendono di giri più in fretta
           (l'LFA va dal minimo al limitatore in circa 0,6 s) */
        rise: turbo ? 1.9 : v10na ? 4.5 : 2.8,
        fall: turbo ? 1.2 : v10na ? 3.2 : 1.7
    };
}

/* Curva di coppia (0..1) in funzione di giri / limitatore:
   turbo = piatta a medi regimi, aspirato = cresce con i giri */

function torque(P, r) {

    if (P.turbo) {
        if (r < 0.3) return 0.6 + r * 1.33;
        if (r < 0.85) return 1;
        return 1 - (r - 0.85) * 0.8;
    }

    return 0.62 + r * 0.7 - r * r * 0.35;
}

/* Velocità (km/h) a cui la marcia g arriva al limitatore */

function gearTop(P, g) {
    return P.v1 * Math.pow(P.q, g - 1);
}

/* ===== HELPER AUDIO ===== */

const REVERB_MIX = 0.14;        /* quota di riverbero (ambiente) */

function clamp(v, min, max) {
    return Math.min(Math.max(v, min), max);
}

function noiseBuffer(ctx) {

    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    return buffer;
}

/* Risposta all'impulso di un ambiente piccolo (garage/abitacolo):
   rumore stereo con decadimento esponenziale, generato in codice */

function impulseResponse(ctx) {

    const length = Math.floor(ctx.sampleRate * 0.7);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);

        for (let i = 0; i < length; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 4);
        }
    }

    return buffer;
}

/* Saturazione morbida: dà "grana" al suono quando si apre il gas */

function shaperCurve(drive) {

    const n = 1024;
    const curve = new Float32Array(n);
    const norm = Math.tanh(drive);

    for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        curve[i] = Math.tanh(drive * x) / norm;
    }

    return curve;
}

function periodicWave(ctx, harmonics) {

    const real = new Float32Array(harmonics.length + 1);
    const imag = new Float32Array(harmonics.length + 1);

    harmonics.forEach((a, i) => {
        imag[i + 1] = a;
    });

    return ctx.createPeriodicWave(real, imag);
}

/* ===== FUNZIONE PUBBLICA ===== */

export function createEngineSound(build, soundDir) {

    const P = profileFor(build);

    let ctx = null;
    let impulse = null;
    let nodes = null;
    let state = "off";          /* off | cranking | running | stopping */
    let stopTimer = null;
    let frame = null;

    let rpm = 0;
    let speed = 0;              /* km/h */
    let gear = 1;
    let shiftTimer = 0;         /* cambiata in corso */
    let downTimer = 0;          /* pausa minima fra due scalate */
    let slipRpm = 0;            /* giri del motore con la frizione che slitta */
    let jitter = 0;             /* micro-variazione dei giri (±0,6%) */
    let throttle = 0;           /* tasto premuto (0/1) */
    let load = 0;               /* gas effettivo, smorzato */
    let boost = 0;              /* pressione turbo 0..1 */
    let cutTimer = 0;           /* limitatore di giri */
    let crankTime = 0;
    let idleTime = 0;
    let lastTime = 0;
    let lastThrottle = 0;
    let crankLimit = 0.7;       /* durata dell'avviamento (s) */
    let samples = null;         /* registrazioni reali, se presenti */

    function getContext() {

        if (!ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;

            if (!AudioCtx) return null;

            ctx = new AudioCtx();
        }

        return ctx;
    }

    /* ===== AUDIO REALE (file opzionali) =====
       Con sounds.json nella cartella si possono dare più loop:
       {
           "loops": [
               { "rpm": 1000, "on": "idle.mp3" },
               { "rpm": 3500, "on": "on_3500.mp3", "off": "off_3500.mp3" },
               { "rpm": 6500, "on": "on_6500.mp3", "off": "off_6500.mp3" }
           ],
           "start": "start.mp3",
           "stop": "stop.mp3"
       }
       - rpm: giri a cui è stato registrato il loop
       - on: gas aperto (obbligatorio se manca off), off: gas chiuso (opzionale)
       Senza sounds.json si cercano idle.mp3 (minimo), rev.mp3 (alti giri),
       start.mp3 e stop.mp3. Senza nessun loop si usa la sintesi. */

    async function decodeFile(dir, file) {

        try {
            const res = await fetch(`${dir}/${file}`);

            if (!res.ok) return null;

            return await ctx.decodeAudioData(await res.arrayBuffer());
        } catch (error) {
            /* file assente o non valido */
            return null;
        }
    }

    async function loadSamples(dir) {

        /* Il contesto nasce sospeso: verrà riattivato alla prima pressione di W */
        if (!getContext()) return;

        let manifest = null;

        try {
            const res = await fetch(`${dir}/sounds.json`);

            if (res.ok) manifest = await res.json();
        } catch (error) {
            /* nessun manifest: nomi predefiniti */
        }

        const m = manifest || {
            loops: [
                { rpm: P.idle, on: "idle.mp3" },
                { rpm: Math.round(P.redline * 0.75), on: "rev.mp3" }
            ],
            start: "start.mp3",
            stop: "stop.mp3"
        };

        const loops = await Promise.all((m.loops || []).map(async (l) => {

            const on = l.on ? await decodeFile(dir, l.on) : null;
            const off = l.off ? await decodeFile(dir, l.off) : null;

            /* Se c'è solo il gas chiuso lo si usa per entrambi */
            return { rpm: Number(l.rpm), on: on || off, off: on ? off : null };
        }));

        const valid = loops
            .filter((l) => l.rpm > 0 && l.on)
            .sort((a, b) => a.rpm - b.rpm);

        if (!valid.length) return;

        const [startBuf, stopBuf] = await Promise.all([
            m.start ? decodeFile(dir, m.start) : null,
            m.stop ? decodeFile(dir, m.stop) : null
        ]);

        samples = { loops: valid, start: startBuf, stop: stopBuf };
    }

    if (soundDir) loadSamples(soundDir);

    function playOnce(buffer, destination) {

        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(destination);
        src.start();

        return src;
    }

    /* Fruscio dell'aria e rotolamento: cresce col quadrato della velocità */

    function buildWind(master, noise, sources) {

        const src = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        src.buffer = noise;
        src.loop = true;
        filter.type = "bandpass";
        filter.Q.value = 0.6;
        gain.gain.value = 0;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        src.start(ctx.currentTime, Math.random() * 1.5);
        sources.push(src);

        return { windFilter: filter, windGain: gain };
    }

    function updateWind(t) {

        const v = speed / P.vmax;

        nodes.windFilter.frequency.setTargetAtTime(300 + speed * 6, t, 0.1);
        nodes.windGain.gain.setTargetAtTime(0.14 * v * v, t, 0.1);
    }

    /* ===== USCITA COMUNE =====
       master -> (secco + riverbero) -> compressore -> casse */

    function buildOutput() {

        const master = ctx.createGain();
        const comp = ctx.createDynamicsCompressor();
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const reverb = ctx.createConvolver();

        master.gain.value = 0;
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        wet.gain.value = REVERB_MIX;

        impulse = impulse || impulseResponse(ctx);
        reverb.buffer = impulse;

        master.connect(dry);
        dry.connect(comp);
        master.connect(reverb);
        reverb.connect(wet);
        wet.connect(comp);
        comp.connect(ctx.destination);

        return { master, comp };
    }

    /* ===== GRAFO AUDIO (registrazioni reali) ===== */

    function buildSampleGraph() {

        const now = ctx.currentTime;
        const { master, comp } = buildOutput();
        const sources = [];

        function loop(buffer) {

            const src = ctx.createBufferSource();
            const gain = ctx.createGain();

            src.buffer = buffer;
            src.loop = true;
            gain.gain.value = 0;
            src.connect(gain);
            gain.connect(master);
            src.start(now, Math.random() * buffer.duration);
            sources.push(src);

            return { src, gain };
        }

        const layers = samples.loops.map((l) => ({
            rpm: l.rpm,
            on: loop(l.on),
            off: l.off ? loop(l.off) : null
        }));

        const wind = buildWind(master, noiseBuffer(ctx), sources);

        return { mode: "samples", master, comp, layers, sources, ...wind };
    }

    /* Giri -> velocità di riproduzione di ogni loop; dissolvenza a potenza
       costante fra i due loop più vicini ai giri e fra gas aperto/chiuso */

    function updateSamples(t, k) {

        const L = nodes.layers;
        const heard = rpm * (1 + jitter);
        const quiet = state === "cranking";
        const weights = L.map(() => 0);

        let i = 0;

        while (i < L.length - 1 && L[i + 1].rpm <= heard) i++;

        if (i === L.length - 1 || heard <= L[i].rpm) {
            weights[i] = 1;
        } else {
            const x = clamp((heard - L[i].rpm) / (L[i + 1].rpm - L[i].rpm), 0, 1);

            weights[i] = Math.cos(x * Math.PI / 2);
            weights[i + 1] = Math.sin(x * Math.PI / 2);
        }

        const onMix = Math.sin(load * Math.PI / 2);
        const offMix = Math.cos(load * Math.PI / 2);

        L.forEach((layer, n) => {

            const w = quiet ? 0 : weights[n];
            const rate = clamp(heard / layer.rpm, 0.5, 2);

            layer.on.src.playbackRate.setTargetAtTime(rate, t, k);

            if (layer.off) {
                layer.off.src.playbackRate.setTargetAtTime(rate, t, k);
                layer.on.gain.gain.setTargetAtTime(w * onMix, t, k);
                layer.off.gain.gain.setTargetAtTime(w * offMix, t, k);
            } else {
                layer.on.gain.gain.setTargetAtTime(w * (0.75 + load * 0.25), t, k);
            }
        });
    }

    /* ===== GRAFO AUDIO (sintetizzato) ===== */

    function buildGraph() {

        const now = ctx.currentTime;
        const noise = noiseBuffer(ctx);
        const { master } = buildOutput();

        /* Risonanze dello scarico ed equalizzazione finale, in serie prima dell'uscita */

        let tail = master;

        const eqStages = EQ_BANDS
            .map((freq, i) => [freq, EQ_Q, P.eq[i]])
            .filter(([, , db]) => db !== 0);

        P.formants.concat(eqStages).reverse().forEach(([freq, q, db]) => {
            const f = ctx.createBiquadFilter();
            f.type = "peaking";
            f.frequency.value = freq;
            f.Q.value = q;
            f.gain.value = db;
            f.connect(tail);
            tail = f;
        });

        /* Catena del motore: armoniche + rombo + respiro -> saturazione -> filtro */

        /* Attenuazione dinamica della "presenza" (1-2 kHz): ad alti giri e gas
           aperto tutte le armoniche finiscono lì, è la zona più fastidiosa */

        const tame = ctx.createBiquadFilter();
        tame.type = "peaking";
        tame.frequency.value = 1500;
        tame.Q.value = 0.6;
        tame.gain.value = 0;
        tame.connect(tail);

        const lowpass = ctx.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.Q.value = 0.8;
        lowpass.connect(tame);

        const shaper = ctx.createWaveShaper();
        shaper.curve = shaperCurve(2.4);
        shaper.oversample = "2x";
        shaper.connect(lowpass);

        const drive = ctx.createGain();
        drive.connect(shaper);

        const main = ctx.createOscillator();
        main.setPeriodicWave(periodicWave(ctx, P.harmonics));
        const mainGain = ctx.createGain();
        main.connect(mainGain);
        mainGain.connect(drive);

        /* Modulazione al ritmo del ciclo motore (ogni 2 giri):
           aggiunge le bande laterali che rendono il suono "vivo" */

        const cycle = ctx.createOscillator();
        cycle.setPeriodicWave(periodicWave(ctx, P.orders));
        const cycleDepth = ctx.createGain();
        cycleDepth.gain.value = 0;
        cycle.connect(cycleDepth);
        cycleDepth.connect(mainGain.gain);

        const sub = ctx.createOscillator();
        sub.type = "sawtooth";
        const subGain = ctx.createGain();
        sub.connect(subGain);
        subGain.connect(drive);

        const body = ctx.createOscillator();
        body.setPeriodicWave(periodicWave(ctx, [1, 0.8, 0.55, 0.35, 0.2]));
        const bodyGain = ctx.createGain();
        bodyGain.gain.value = 0;
        body.connect(bodyGain);
        bodyGain.connect(drive);

        /* Rombo: rumore grave la cui ampiezza segue il ciclo (stesso modulatore
           delle irregolarità): inviluppo = livello x (1 + 0,8 x ciclo) */

        const rumble = ctx.createBufferSource();
        rumble.buffer = noise;
        rumble.loop = true;
        const rumbleFilter = ctx.createBiquadFilter();
        rumbleFilter.type = "lowpass";
        rumbleFilter.Q.value = 0.5;
        const rumbleGain = ctx.createGain();
        rumbleGain.gain.value = 0;
        const rumbleDepth = ctx.createGain();
        rumbleDepth.gain.value = 0;
        rumble.connect(rumbleFilter);
        rumbleFilter.connect(rumbleGain);
        rumbleGain.connect(drive);
        cycle.connect(rumbleDepth);
        rumbleDepth.connect(rumbleGain.gain);

        const breath = ctx.createBufferSource();
        breath.buffer = noise;
        breath.loop = true;
        const breathFilter = ctx.createBiquadFilter();
        breathFilter.type = "bandpass";
        breathFilter.Q.value = 1.2;
        const breathGain = ctx.createGain();
        breath.connect(breathFilter);
        breathFilter.connect(breathGain);
        breathGain.connect(drive);

        /* Fischio turbo, sibilo elettrico e motorino d'avviamento: puliti, dopo il filtro */

        const whistle = ctx.createOscillator();
        whistle.type = "sine";
        const whistleGain = ctx.createGain();
        whistleGain.gain.value = 0;
        whistle.connect(whistleGain);
        whistleGain.connect(master);

        const whine = ctx.createOscillator();
        whine.type = "triangle";
        const whineGain = ctx.createGain();
        whineGain.gain.value = 0;
        whine.connect(whineGain);
        whineGain.connect(master);

        const starter = ctx.createOscillator();
        starter.type = "sawtooth";
        starter.frequency.value = 95;
        const starterFilter = ctx.createBiquadFilter();
        starterFilter.type = "lowpass";
        starterFilter.frequency.value = 900;
        const starterGain = ctx.createGain();
        starterGain.gain.value = 0;
        starter.connect(starterFilter);
        starterFilter.connect(starterGain);
        starterGain.connect(master);

        const sources = [main, cycle, sub, body, rumble, breath, whistle, whine, starter];

        sources.forEach((s) => s.start(now));

        /* Urlo e raschio (solo se previsti dal profilo): dopo la saturazione,
           così restano puliti e passano dalle risonanze dello scarico */

        const extra = {};

        if (P.scream > 0) {
            extra.scream = ctx.createOscillator();
            extra.scream.setPeriodicWave(periodicWave(ctx, [0.15, 0.7, 1, 0.55, 0.3, 0.15]));
            const screamHp = ctx.createBiquadFilter();
            screamHp.type = "highpass";
            screamHp.frequency.value = 600;
            screamHp.Q.value = 0.7;
            extra.screamGain = ctx.createGain();
            extra.screamGain.gain.value = 0;
            extra.scream.connect(screamHp);
            screamHp.connect(extra.screamGain);
            extra.screamGain.connect(lowpass);
            extra.scream.start(now);
            sources.push(extra.scream);
        }

        if (P.rasp > 0) {

            /* Rumore la cui ampiezza segue gli scoppi: inviluppo = livello x (1 + impulso) */

            const rasp = ctx.createBufferSource();
            rasp.buffer = noise;
            rasp.loop = true;
            extra.raspFilter = ctx.createBiquadFilter();
            extra.raspFilter.type = "bandpass";
            extra.raspFilter.Q.value = 0.5;     /* banda larga: riempie lo spettro */
            extra.raspGain = ctx.createGain();
            extra.raspGain.gain.value = 0;
            rasp.connect(extra.raspFilter);
            extra.raspFilter.connect(extra.raspGain);
            extra.raspGain.connect(lowpass);

            extra.pulse = ctx.createOscillator();
            extra.pulse.setPeriodicWave(periodicWave(ctx, [1, 0.7, 0.45, 0.25]));
            extra.pulseDepth = ctx.createGain();
            extra.pulseDepth.gain.value = 0;
            extra.pulse.connect(extra.pulseDepth);
            extra.pulseDepth.connect(extra.raspGain.gain);

            /* Partenza casuale nel buffer: non deve coincidere col respiro */
            rasp.start(now, 0.3 + Math.random() * 1.4);
            extra.pulse.start(now);
            sources.push(rasp, extra.pulse);
        }

        const wind = buildWind(master, noise, sources);

        return {
            mode: "synth",
            ...wind,
            ...extra,
            noise, master, lowpass, tame, drive,
            main, mainGain, cycle, cycleDepth, sub, subGain, body, bodyGain,
            rumbleFilter, rumbleGain, rumbleDepth,
            breathFilter, breathGain,
            whistle, whistleGain, whine, whineGain,
            starterGain,
            sources
        };
    }

    function teardown() {

        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;

        if (stopTimer !== null) clearTimeout(stopTimer);
        stopTimer = null;

        if (nodes) {
            nodes.sources.forEach((s) => {
                try { s.stop(); } catch (error) { /* già fermato */ }
            });
            nodes.master.disconnect();
        }

        nodes = null;
        state = "off";
        rpm = 0;
        speed = 0;
        gear = 1;
        shiftTimer = 0;
        downTimer = 0;
        slipRpm = 0;
        jitter = 0;
        load = 0;
        boost = 0;
    }

    /* Breve raffica di rumore filtrato (pop-off turbo, scoppiettii in rilascio) */

    function burst(freq, q, type, peak, decay) {

        /* Con le registrazioni reali i rumori sintetici stonerebbero */
        if (!nodes || nodes.mode === "samples") return;

        const t = ctx.currentTime;
        const src = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        src.buffer = nodes.noise;
        filter.type = type;
        filter.frequency.value = freq;
        filter.Q.value = q;
        gain.gain.setValueAtTime(peak, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(nodes.master);
        src.start(t, Math.random() * 1.5, decay + 0.05);
    }

    /* ===== SIMULAZIONE GIRI E PARAMETRI ===== */

    function tick() {

        frame = requestAnimationFrame(tick);

        const nowMs = performance.now();
        const dt = Math.min((nowMs - lastTime) / 1000, 0.05);
        lastTime = nowMs;

        const t = ctx.currentTime;
        const k = 0.02;

        if (state === "cranking") {

            /* Avviamento: giri bassi e irregolari, poi il motore "prende" */

            crankTime += dt;
            rpm = 230 + Math.sin(crankTime * Math.PI * 2 * 5.5) * 70;
            if (nodes.starterGain) nodes.starterGain.gain.setTargetAtTime(P.hybrid ? 0 : 0.05, t, k);

            if (crankTime > crankLimit) {
                state = "running";
                rpm = nodes.mode === "samples" ? P.idle * 1.2 : P.idle * 2.1;
                slipRpm = rpm;
                if (nodes.starterGain) nodes.starterGain.gain.setTargetAtTime(0, t, 0.05);
            }

        } else {

            /* Limitatore (solo in ultima marcia) e taglio di coppia durante la cambiata */

            if (cutTimer > 0) cutTimer -= dt;
            if (shiftTimer > 0) shiftTimer -= dt;
            if (downTimer > 0) downTimer -= dt;

            const gas = cutTimer > 0 || shiftTimer > 0 ? 0 : throttle;
            const wobble = Math.sin(nowMs * 0.004) * 18 + Math.sin(nowMs * 0.011) * 10;
            const top = gearTop(P, gear);

            /* Giri imposti dalle ruote attraverso la marcia inserita */

            const coupled = (speed / top) * P.redline;

            /* In 1ª la frizione slitta: da fermi il motore sale ai giri di stacco */

            const slipTarget = throttle ? P.launch : P.idle + wobble;

            slipRpm += (slipTarget - slipRpm) * Math.min((throttle ? P.rise : P.fall) * dt, 1);

            /* La frizione si chiude in modo graduale: massimo "morbido" fra giri
               di stacco e giri delle ruote, così non c'è lo scalino (giri fermi
               e poi di colpo in salita) quando la frizione smette di slittare */

            const want = gear === 1
                ? Math.pow(Math.pow(coupled, 4) + Math.pow(slipRpm, 4), 0.25)
                : Math.max(coupled, P.idle + wobble);

            rpm += (want - rpm) * Math.min(18 * dt, 1);
            load += (gas - load) * Math.min(14 * dt, 1);

            /* Velocità: spinta (coppia x rapporto) meno resistenze.
               Col gas premuto la velocità non cala mai, nemmeno in cambiata */

            const r = rpm / P.redline;
            const drag = P.drag * speed * speed + 1.5;

            let accel = gas
                ? P.accel * torque(P, r) * (P.v1 / top) - drag
                : -(drag + 5 + 14 * r);   /* rilascio: resistenze + freno motore */

            if (throttle) accel = Math.max(accel, 0);

            speed = clamp(speed + accel * dt, 0, P.vmax);

            /* Cambio automatico: sale vicino al limitatore, scala solo in rilascio */

            if (throttle && gear < P.gears && rpm >= P.redline * 0.96 && shiftTimer <= 0) {
                gear++;
                shiftTimer = P.shiftTime;

                if (P.turbo && boost > 0.4) {
                    burst(2300, 1.4, "bandpass", 0.2 * boost, 0.3);
                } else {
                    burst(900, 0.7, "lowpass", 0.4, 0.07);
                }
            }

            /* In rilascio scala una marcia alla volta appena la marcia inferiore
               resta sotto il 62% del limitatore: motore sempre "pronto" */

            if (!throttle && gear > 1 && downTimer <= 0 &&
                speed / gearTop(P, gear - 1) < 0.62) {
                gear--;
                downTimer = 0.45;

                /* Doppietta: breve colpo di gas automatico */
                burst(800, 0.7, "lowpass", 0.25, 0.08);
            }

            if (throttle && gear === P.gears && rpm >= P.redline * 0.985) cutTimer = 0.07;

            /* Turbo: la pressione sale con gas e giri, con un po' di ritardo */

            if (P.turbo) {
                const want = gas && rpm > 2500 ? Math.min((rpm - 2500) / 3000, 1) : 0;

                boost += (want - boost) * Math.min((want > boost ? 1.6 : 4) * dt, 1);

                if (lastThrottle && !throttle && boost > 0.4) {
                    burst(2300, 1.4, "bandpass", 0.28 * boost, 0.45);
                }
            }

            /* Scoppiettii allo scarico in rilascio */

            if (!gas && load < 0.15 && rpm > P.redline * 0.4 && Math.random() < dt * 7) {
                burst(700 + Math.random() * 600, 0.7, "lowpass", 0.35 + Math.random() * 0.3, 0.06);
            }

            /* Dopo qualche secondo fermo al minimo il motore si spegne da solo */

            idleTime = throttle || speed > 1 ? 0 : idleTime + dt;

            if (idleTime > 7 && state === "running") stop();
        }

        lastThrottle = throttle;

        /* Micro-variazione casuale e lenta dei giri: nessun motore è perfettamente regolare */

        jitter = clamp((jitter + (Math.random() - 0.5) * dt * 0.08) * (1 - dt * 2), -0.006, 0.006);

        updateWind(t);

        if (nodes.mode === "samples") {
            updateSamples(t, k);
            return;
        }

        /* Frequenza di scoppio: giri/min / 60 x cilindri / 2 (motore a 4 tempi) */

        const heard = rpm * (1 + jitter);
        const fire = (heard / 60) * (P.cyl / 2);
        const ratio = rpm / P.redline;
        /* Ad alti giri il tono principale cede un po' di spazio a rombo e corpo */
        const mainLevel = (0.32 + load * 0.25) * (1 - ratio * 0.2) * (1 + (Math.random() - 0.5) * 0.06);

        nodes.main.frequency.setTargetAtTime(fire, t, k);
        nodes.sub.frequency.setTargetAtTime(fire / 2, t, k);
        nodes.mainGain.gain.setTargetAtTime(mainLevel, t, k);
        nodes.subGain.gain.setTargetAtTime(P.sub * (0.3 + load * 0.35) + load * ratio * 0.15, t, k);

        /* Corpo: ordine 1 di rotazione (giri/60), cresce con giri e gas */

        nodes.body.frequency.setTargetAtTime(heard / 60, t, k);
        nodes.bodyGain.gain.setTargetAtTime(P.body * (0.25 + load * 0.75) * (0.35 + ratio * 0.65), t, k);

        /* Rombo: filtro che segue la frequenza di scoppio, più forte con gas e giri */

        const rumbleLevel = P.rumble * (0.3 + load * 0.7) * (0.4 + ratio * 0.6);

        nodes.rumbleFilter.frequency.setTargetAtTime(clamp(fire * 2, 150, 1400), t, k);
        nodes.rumbleGain.gain.setTargetAtTime(rumbleLevel, t, k);
        nodes.rumbleDepth.gain.setTargetAtTime(rumbleLevel * 0.8, t, k);

        /* Ciclo completo = 2 giri: l'irregolarità cresce col gas
           e si attenua solo un po' ad alti giri */

        nodes.cycle.frequency.setTargetAtTime(heard / 120, t, k);
        nodes.cycleDepth.gain.setTargetAtTime(mainLevel * Math.min(P.lumpy + load * 0.45, 0.8) * (1 - ratio * 0.3), t, k);

        /* Aspirazione: il fruscio non sale oltre 1,6 kHz, se no diventa un sibilo */

        nodes.breathFilter.frequency.setTargetAtTime(clamp(fire * 2.5, 120, 1600), t, k);
        nodes.breathGain.gain.setTargetAtTime(0.05 + load * ratio * P.intake, t, k);

        /* Saturazione un po' più leggera ad alti giri: meno armoniche stridule */

        nodes.drive.gain.setTargetAtTime((0.55 + load * 1.3 * (1 - ratio * 0.3)) * P.drive, t, k);

        /* Urlo: quasi assente al minimo, domina vicino al limitatore a gas aperto */

        if (nodes.scream) {
            nodes.scream.frequency.setTargetAtTime(fire, t, k);
            nodes.screamGain.gain.setTargetAtTime(P.scream * (0.15 + load * 0.85) * ratio * ratio, t, k);
        }

        /* Raschio: impulsi alla frequenza di scoppio, rumore centrato sulla 3ª armonica
           (sui turbo non oltre 2,5 kHz: la turbina attutisce lo scarico) */

        if (nodes.raspGain) {
            const raspLevel = P.rasp * (0.25 + load * 0.75) * (0.3 + ratio * 0.7);

            nodes.pulse.frequency.setTargetAtTime(fire, t, k);
            nodes.raspFilter.frequency.setTargetAtTime(clamp(fire * 3, 600, P.turbo ? 2500 : 5000), t, k);
            nodes.raspGain.gain.setTargetAtTime(raspLevel, t, k);
            nodes.pulseDepth.gain.setTargetAtTime(raspLevel, t, k);
        }

        nodes.tame.gain.setTargetAtTime(-10 * (0.4 + load * 0.6) * ratio * ratio, t, 0.05);

        /* Filtro dello scarico: dipende poco dai giri (le risonanze di un tubo
           non si spostano col regime), così ad alti giri non si apre fino a 6 kHz */

        const cutoff = 450 + (300 + load * 2600 + rpm * 0.15) * P.bright;

        nodes.lowpass.frequency.setTargetAtTime(Math.min(cutoff, P.turbo ? 3200 : 5000), t, k);

        /* Fischio turbo: fino a ~5 kHz, un seno puro più in alto ferisce le orecchie */

        nodes.whistle.frequency.setTargetAtTime(1500 + boost * 3300, t, k);
        nodes.whistleGain.gain.setTargetAtTime(boost * 0.022, t, 0.05);

        if (P.hybrid) {
            nodes.whine.frequency.setTargetAtTime(300 + rpm * 0.45, t, k);
            nodes.whineGain.gain.setTargetAtTime(0.008 + load * 0.02, t, k);
        }
    }

    /* ===== AZIONI ===== */

    function start() {

        if (!getContext()) return false;

        if (ctx.state === "suspended") ctx.resume();

        teardown();

        if (samples) {
            nodes = buildSampleGraph();

            /* I loop entrano quando la registrazione di avviamento sta finendo */
            if (samples.start) {
                playOnce(samples.start, nodes.comp);
                crankLimit = Math.min(samples.start.duration * 0.8, 3);
            } else {
                crankLimit = 0.05;
            }
        } else {
            nodes = buildGraph();
            crankLimit = P.hybrid ? 0.3 : 0.7;
        }

        state = "cranking";
        crankTime = 0;
        idleTime = 0;
        cutTimer = 0;
        lastTime = performance.now();
        nodes.master.gain.setTargetAtTime(0.5, ctx.currentTime, 0.05);
        tick();

        return true;
    }

    function press() {

        if (state === "off" || state === "stopping") {
            if (!start()) return;
        }

        throttle = 1;
        idleTime = 0;
    }

    function release() {
        throttle = 0;
    }

    function stop() {

        if (state === "off" || state === "stopping" || !nodes) return;

        state = "stopping";
        throttle = 0;

        if (nodes.mode === "samples" && samples.stop) playOnce(samples.stop, nodes.comp);

        nodes.master.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
        stopTimer = setTimeout(teardown, 1200);
    }

    return {
        press,
        release,
        stop,

        get running() {
            return state === "running" || state === "cranking";
        },

        /* Giri rispetto al minimo: usato per accelerare l'animazione 3D */
        get rpmFactor() {
            return state === "off" ? 1 : Math.max(rpm, 1) / P.idle;
        },

        /* Valori per gli strumenti (contagiri e tachimetro) */
        get rpm() {
            return state === "off" ? 0 : rpm;
        },

        get speed() {
            return speed;
        },

        get gear() {
            return gear;
        },

        get throttle() {
            return throttle;
        },

        redline: P.redline,
        vmax: P.vmax
    };
}
