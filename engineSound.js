/* =========================================================
   SUONO MOTORE (Web Audio API, sintetizzato)
   Nessun file audio: il suono è generato a partire dai dati
   dell'auto (vehicles[id].build):
   - cyl: numero di cilindri (frequenza di scoppio e timbro)
   - turbos: fischio della turbina e valvola pop-off al rilascio
   - hybrid: sibilo dei motori elettrici
   Uso: press() = avvio + gas, release() = gas chiuso, stop() = spegnimento.
   ========================================================= */

/* ===== PROFILO DEL MOTORE ===== */

/* Armoniche (ampiezza dei multipli della frequenza di scoppio):
   pochi cilindri = suono più ruvido, V12 = suono più pulito e acuto */

const HARMONICS = {
    6:  [1, 0.75, 0.55, 0.4, 0.3, 0.22, 0.15, 0.1, 0.07],
    10: [1, 0.95, 0.4, 0.55, 0.22, 0.3, 0.12, 0.14],
    12: [1, 0.6, 0.32, 0.22, 0.14, 0.1, 0.06]
};

function profileFor(build) {

    const b = build || {};
    const cyl = b.cyl || 6;
    const turbo = (b.turbos || 0) > 0;
    const hybrid = Boolean(b.hybrid);

    let redline;

    if (turbo) {
        redline = cyl >= 12 ? 6800 : 7800;
    } else {
        redline = cyl === 10 ? 9000 : 9500;
    }

    return {
        cyl,
        turbo,
        hybrid,
        idle: cyl >= 12 ? 950 : 1000,
        redline,
        harmonics: HARMONICS[cyl >= 12 ? 12 : cyl >= 10 ? 10 : 6],

        /* Rombo sotto la frequenza di scoppio: forte sui V6, quasi assente sui V12 */
        sub: cyl >= 12 ? 0.12 : cyl >= 10 ? 0.3 : 0.55,

        /* Prontezza: gli aspirati salgono e scendono di giri più in fretta */
        rise: turbo ? 1.9 : 2.8,
        fall: turbo ? 1.2 : 1.7
    };
}

/* ===== HELPER AUDIO ===== */

function noiseBuffer(ctx) {

    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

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

export function createEngineSound(build) {

    const P = profileFor(build);

    let ctx = null;
    let nodes = null;
    let state = "off";          /* off | cranking | running | stopping */
    let stopTimer = null;
    let frame = null;

    let rpm = 0;
    let throttle = 0;           /* tasto premuto (0/1) */
    let load = 0;               /* gas effettivo, smorzato */
    let boost = 0;              /* pressione turbo 0..1 */
    let cutTimer = 0;           /* limitatore di giri */
    let crankTime = 0;
    let idleTime = 0;
    let lastTime = 0;
    let lastThrottle = 0;

    /* ===== GRAFO AUDIO ===== */

    function buildGraph() {

        const now = ctx.currentTime;
        const noise = noiseBuffer(ctx);

        const master = ctx.createGain();
        const comp = ctx.createDynamicsCompressor();

        master.gain.value = 0;
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        master.connect(comp);
        comp.connect(ctx.destination);

        /* Catena del motore: armoniche + rombo + respiro -> saturazione -> filtro */

        const lowpass = ctx.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.Q.value = 0.8;
        lowpass.connect(master);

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

        const sub = ctx.createOscillator();
        sub.type = "sawtooth";
        const subGain = ctx.createGain();
        sub.connect(subGain);
        subGain.connect(drive);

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

        [main, sub, breath, whistle, whine, starter].forEach((s) => s.start(now));

        return {
            noise, master, lowpass, drive,
            main, mainGain, sub, subGain,
            breathFilter, breathGain,
            whistle, whistleGain, whine, whineGain,
            starterGain,
            sources: [main, sub, breath, whistle, whine, starter]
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
        load = 0;
        boost = 0;
    }

    /* Breve raffica di rumore filtrato (pop-off turbo, scoppiettii in rilascio) */

    function burst(freq, q, type, peak, decay) {

        if (!nodes) return;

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
            nodes.starterGain.gain.setTargetAtTime(P.hybrid ? 0 : 0.05, t, k);

            if (crankTime > (P.hybrid ? 0.3 : 0.7)) {
                state = "running";
                rpm = P.idle * 2.1;
                nodes.starterGain.gain.setTargetAtTime(0, t, 0.05);
            }

        } else {

            /* Limitatore: al limite dei giri taglia il gas per un istante */

            if (cutTimer > 0) cutTimer -= dt;

            const gas = cutTimer > 0 ? 0 : throttle;

            if (gas && rpm >= P.redline * 0.985) cutTimer = 0.07;

            const wobble = Math.sin(nowMs * 0.004) * 18 + Math.sin(nowMs * 0.011) * 10;
            const target = gas ? P.redline : P.idle + wobble;
            const rate = gas ? P.rise * (1.15 - (rpm / P.redline) * 0.5) : P.fall;

            rpm += (target - rpm) * Math.min(rate * dt, 1);
            load += (gas - load) * Math.min(14 * dt, 1);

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

            /* Dopo qualche secondo al minimo il motore si spegne da solo */

            idleTime = throttle ? 0 : idleTime + dt;

            if (idleTime > 7 && state === "running") stop();
        }

        lastThrottle = throttle;

        /* Frequenza di scoppio: giri/min / 60 x cilindri / 2 (motore a 4 tempi) */

        const fire = (rpm / 60) * (P.cyl / 2);
        const ratio = rpm / P.redline;

        nodes.main.frequency.setTargetAtTime(fire, t, k);
        nodes.sub.frequency.setTargetAtTime(fire / 2, t, k);
        nodes.mainGain.gain.setTargetAtTime(0.32 + load * 0.25, t, k);
        nodes.subGain.gain.setTargetAtTime(P.sub * (0.3 + load * 0.35), t, k);

        nodes.breathFilter.frequency.setTargetAtTime(Math.max(fire * 2.5, 120), t, k);
        nodes.breathGain.gain.setTargetAtTime(0.05 + load * ratio * 0.35, t, k);

        nodes.drive.gain.setTargetAtTime(0.55 + load * 1.3, t, k);
        nodes.lowpass.frequency.setTargetAtTime(Math.min(450 + rpm * 0.35 + load * 2600, 12000), t, k);

        nodes.whistle.frequency.setTargetAtTime(1800 + boost * 5200, t, k);
        nodes.whistleGain.gain.setTargetAtTime(boost * 0.03, t, 0.05);

        if (P.hybrid) {
            nodes.whine.frequency.setTargetAtTime(300 + rpm * 0.45, t, k);
            nodes.whineGain.gain.setTargetAtTime(0.008 + load * 0.02, t, k);
        }
    }

    /* ===== AZIONI ===== */

    function start() {

        if (!ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;

            if (!AudioCtx) return false;

            ctx = new AudioCtx();
        }

        if (ctx.state === "suspended") ctx.resume();

        teardown();

        nodes = buildGraph();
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
        }
    };
}
