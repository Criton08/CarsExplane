import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildComponent } from "./components3d.js";
import { createEngineSound } from "./engineSound.js";

/* =========================================================
   HERO - SLIDER IMMAGINI
   ========================================================= */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clock = new THREE.Clock();

const params = new URLSearchParams(window.location.search);
const carId = params.get("car") || "01";

const vehicles = {
    "01": { brand: "Alfa Romeo", name: "33 Stradale", tagline: "Una supercar da collezione, erede di un mito.", description: "L'Alfa Romeo 33 Stradale rilancia il nome della leggendaria sportiva del 1967, una delle auto più belle mai costruite, con una produzione limitata e in gran parte artigianale. Le linee scolpite, le superfici tese e le portiere a farfalla ne fanno un'opera di design prima ancora che una supercar.\n\nSotto la carrozzeria c'è un telaio in fibra di carbonio e un V6 biturbo di 3,0 litri montato in posizione posteriore centrale, abbinato a un cambio a doppia frizione. L'obiettivo è unire il carattere passionale del Biscione alla precisione di una vettura da pista omologata per la strada.", details: {
        engine: "V6 3,0 litri biturbo a 90°, montato in posizione posteriore centrale.",
        transmission: "Cambio a doppia frizione che trasmette la potenza alle sole ruote posteriori.",
        suspension: "Schema a quadrilateri sovrapposti, tipico delle supercar a trazione posteriore.",
        brakes: "Impianto frenante ad alte prestazioni con dischi di grande diametro e pinze ad alta rigidità.",
        body: "Struttura in fibra di carbonio con pannelli di carrozzeria lavorati a mano."
    }, year: "2023", engine: "V6 3.0 biturbo", model: "models/vehicle01.glb", build: { cyl: 6, bank: 90, turbos: 2, vmax: 333, accent: 0xd0021b, gears: 6, trans: "dct", spokes: 5 } },
    "02": { brand: "Maserati", name: "MC20", tagline: "La rinascita sportiva di Maserati.", description: "La Maserati MC20 segna il ritorno del Tridente ai vertici delle supercar. Il nome sta per Maserati Corse 2020 e rappresenta un nuovo inizio: una vettura progettata a Modena, con un'impronta tecnica molto vicina al mondo delle competizioni.\n\nIl cuore è il V6 Nettuno, un 3,0 litri biturbo sviluppato internamente, tra i primi motori stradali con precamera di combustione derivata dalla Formula 1. Lo accompagnano un monoscocca in fibra di carbonio, un peso contenuto e un cambio a doppia frizione a otto rapporti.", details: {
        engine: "V6 Nettuno 3,0 litri biturbo con precamera di combustione, circa 630 CV.",
        transmission: "Cambio a doppia frizione a otto rapporti, trazione posteriore.",
        suspension: "Sospensioni a quadrilateri sovrapposti su tutti e quattro gli angoli.",
        brakes: "Impianto Brembo con dischi in carboceramica disponibili a richiesta.",
        body: "Monoscocca in fibra di carbonio, la base della leggerezza e della rigidità."
    }, year: "2020", engine: "V6 3.0 biturbo Nettuno", model: "models/vehicle02.glb", build: { cyl: 6, bank: 90, turbos: 2, vmax: 325, accent: 0x1f5bd6, gears: 8, trans: "dct", spokes: 10 } },
    "03": { brand: "Pagani", name: "Utopia", tagline: "Arte e ingegneria senza compromessi.", description: "La Pagani Utopia è l'ultima creazione di Horacio Pagani, pensata per chi cerca un'auto rara, sonora e fatta a mano. Ogni dettaglio, dalle bocchette in metallo agli strumenti dell'abitacolo, viene lavorato con una cura vicina alla gioielleria.\n\nMonta un V12 biturbo di 6,0 litri di origine AMG, con una scelta controcorrente: un cambio manuale a sette marce disponibile accanto all'automatico. Il telaio unisce fibra di carbonio e titanio per ottenere leggerezza e rigidità, in una carrozzeria dalle forme ispirate al design italiano classico.", details: {
        engine: "V12 6,0 litri biturbo, circa 864 CV, sviluppato con la collaborazione di AMG.",
        transmission: "Cambio manuale a sette marce oppure automatico a sette rapporti.",
        suspension: "Sospensioni a quadrilateri sovrapposti con ammortizzatori ad alte prestazioni.",
        brakes: "Dischi carboceramici di grandi dimensioni con pinze a più pistoncini.",
        body: "Monoscocca in carbonio e titanio, con lavorazioni artigianali a mano."
    }, year: "2022", engine: "V12 6.0 biturbo", model: "models/vehicle03.glb", build: { cyl: 12, bank: 60, turbos: 2, vmax: 350, accent: 0xc9a227, gears: 7, trans: "manual", spokes: 6 } },
    "04": { brand: "Lamborghini", name: "Revuelto", tagline: "Il primo V12 ibrido plug-in di Lamborghini.", description: "La Lamborghini Revuelto è la prima supercar di serie ibrida plug-in del marchio di Sant'Agata Bolognese. Sostituisce l'Aventador e inaugura una nuova era: il V12 non scompare, ma viene affiancato da componenti elettrici per aumentare prestazioni ed efficienza.\n\nIl motore termico è un V12 aspirato di 6,5 litri, accoppiato a tre motori elettrici e a un cambio a doppia frizione a otto rapporti. La potenza combinata supera i 1000 CV, con trazione integrale, modalità di guida che vanno dall'uso elettrico alla pista e una struttura in fibra di carbonio.", details: {
        engine: "V12 6,5 litri aspirato, in posizione posteriore, con tre motori elettrici: potenza totale di circa 1015 CV.",
        transmission: "Doppia frizione a otto rapporti con trazione integrale.",
        suspension: "Sospensioni a quadrilateri sovrapposti con assetto regolabile.",
        brakes: "Dischi carboceramici con recupero di energia in frenata grazie al sistema ibrido.",
        electrical: "Sistema ibrido plug-in con batteria ad alta tensione e tre motori elettrici.",
        body: "Telaio monoscocca in fibra di carbonio con struttura anteriore in alluminio."
    }, year: "2023", engine: "V12 6.5 ibrido plug-in", model: "models/vehicle04.glb", build: { cyl: 12, bank: 60, turbos: 0, hybrid: true, vmax: 350, accent: 0xd9c400, gears: 8, trans: "dct", spokes: 5 } },
    "05": { brand: "Lexus", name: "LFA", tagline: "Una supercar nata per essere ascoltata.", description: "La Lexus LFA è un caso unico nella storia del marchio: una supercar sviluppata in circa un decennio, prodotta in soli 500 esemplari e costruita con ampio uso di fibra di carbonio. Per realizzarla, Toyota ha creato un telaio in materiale composito in un proprio reparto interno.\n\nIl motore è un V10 aspirato di 4,8 litri progettato per salire di giri in modo fulmineo, tanto che il contagiri è digitale. Il suo suono, messo a punto con la collaborazione di Yamaha, è diventato leggenda tra gli appassionati e ancora oggi è uno degli elementi più apprezzati della vettura.", details: {
        engine: "V10 4,8 litri aspirato, circa 560 CV, con un regime di rotazione molto alto.",
        transmission: "Cambio sequenziale robotizzato a sei rapporti montato al posteriore, trazione posteriore.",
        suspension: "Sospensioni a quadrilateri sovrapposti con taratura sportiva.",
        brakes: "Freni carboceramici con pinze ad alte prestazioni.",
        body: "Telaio e carrozzeria in plastica rinforzata con fibra di carbonio (CFRP)."
    }, year: "2009", engine: "V10 4.8 aspirato", model: "models/vehicle05.glb", build: { cyl: 10, bank: 72, turbos: 0, vmax: 325, accent: 0xff7a00, gears: 6, trans: "amt", spokes: 10 } },
    "06": { brand: "Ferrari", name: "SP3 Daytona", tagline: "Un V12 aspirato con carrozzeria targa.", description: "La Ferrari Daytona SP3 appartiene alla serie Icona, vetture a tiratura limitata che reinterpretano lo spirito dei prototipi sportivi del passato. Il nome ricorda la tripletta Ferrari alla 24 Ore di Daytona del 1967.\n\nÈ una barchetta a tetto targa con un V12 aspirato di 6,5 litri collocato dietro l'abitacolo, derivato da quello della 812 Competizione. Telaio in carbonio, cambio a doppia frizione a sette rapporti e un'aerodinamica integrata nella carrozzeria completano un progetto pensato per emozionare più che per fare numeri.", details: {
        engine: "V12 6,5 litri aspirato, circa 840 CV, derivato dalla famiglia dei V12 Ferrari.",
        transmission: "Doppia frizione a sette rapporti, trazione posteriore.",
        suspension: "Sospensioni a quadrilateri sovrapposti con ammortizzatori a controllo elettronico.",
        brakes: "Impianto frenante carboceramico con pinze monoblocco.",
        body: "Telaio in fibra di carbonio con tetto targa rimovibile."
    }, year: "2021", engine: "V12 6.5 aspirato", model: "models/vehicle06.glb", build: { cyl: 12, bank: 65, turbos: 0, vmax: 340, accent: 0xe10600, gears: 7, trans: "dct", spokes: 5 } }
};

if (!vehicles[carId]) {
    window.location.replace("index.html");
}

const vehicle = vehicles[carId] || vehicles["01"];

/* ===== INTESTAZIONE PAGINA ===== */

document.title = `${vehicle.brand} ${vehicle.name} — Vehicle Anatomy`;

const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
};

setText("vehicleBrand", vehicle.brand);
setText("vehicleName", vehicle.name);
setText("vehicleYear", vehicle.year);
setText("vehicleEngine", vehicle.engine);
setText("vehicleTagline", vehicle.tagline);
setText("vehicleDescription", vehicle.description);
setText("vehicleIndex", `${carId} / 06`);

/* Segnala a fx.js che i dati sono pronti (contatori animati) */

window.dispatchEvent(new Event("va:ready"));

const prevId = String(((parseInt(carId) + 4) % 6) + 1).padStart(2, "0");
const nextId = String((parseInt(carId) % 6) + 1).padStart(2, "0");

const prevLink = document.getElementById("prevVehicle");
const nextLink = document.getElementById("nextVehicle");

if (prevLink) {
    prevLink.href = `vehicle.html?car=${prevId}`;
    prevLink.querySelector("span").textContent = `${vehicles[prevId].brand} ${vehicles[prevId].name}`;
}

if (nextLink) {
    nextLink.href = `vehicle.html?car=${nextId}`;
    nextLink.querySelector("span").textContent = `${vehicles[nextId].brand} ${vehicles[nextId].name}`;
}

const heroImage1 = document.getElementById("heroImage1");
const heroImage2 = document.getElementById("heroImage2");

const autoFolder = `auto${parseInt(carId)}`;

const heroImages = [
    `img/${autoFolder}/01.jpg`,
    `img/${autoFolder}/02.jpg`,
    `img/${autoFolder}/03.jpg`,
    `img/${autoFolder}/04.jpg`,
    `img/${autoFolder}/05.jpg`,
    `img/${autoFolder}/06.jpg`
];

let heroIndex = 0;
let heroShowingFirst = true;

if (heroImage1 && heroImage2) {

    heroImage1.src = heroImages[0];
    heroImage2.src = heroImages[1];

    setInterval(() => {

        heroIndex = (heroIndex + 1) % heroImages.length;

        if (heroShowingFirst) {

            heroImage2.src = heroImages[heroIndex];

            heroImage2.classList.add("active");
            heroImage1.classList.remove("active");

        } else {

            heroImage1.src = heroImages[heroIndex];

            heroImage1.classList.add("active");
            heroImage2.classList.remove("active");
        }

        heroShowingFirst = !heroShowingFirst;

    }, 4000);
}


/* =========================================================
   DATI COMPONENTI
   ========================================================= */

const components = {

    engine: {
        number: "01",
        category: "PROPULSIONE",
        title: "Motore",
        description:
            "Il motore è il cuore della vettura. Trasforma l'energia del carburante o dell'elettricità in energia meccanica necessaria per muovere l'automobile.",
        function:
            "Produce la coppia che viene trasmessa alle ruote attraverso il sistema di trasmissione.",
        parts: [
            "Blocco motore",
            "Pistoni",
            "Albero motore",
            "Distribuzione",
            "Sistema di alimentazione",
            "Sistema di scarico"
        ],
        icon: "engine"
    },

    transmission: {
        number: "02",
        category: "TRASMISSIONE",
        title: "Trasmissione",
        description:
            "La trasmissione trasferisce la potenza prodotta dal motore alle ruote motrici.",
        function:
            "Permette di modificare coppia e velocità attraverso il cambio e gli altri organi della trasmissione.",
        parts: [
            "Cambio",
            "Frizione",
            "Albero di trasmissione",
            "Differenziale",
            "Semialberi"
        ],
        icon: "transmission"
    },

    suspension: {
        number: "03",
        category: "DINAMICA",
        title: "Sospensioni",
        description:
            "Le sospensioni collegano le ruote alla carrozzeria permettendo loro di seguire le irregolarità della strada.",
        function:
            "Migliorano comfort, stabilità e tenuta di strada mantenendo il contatto tra pneumatici e asfalto.",
        parts: [
            "Ammortizzatori",
            "Molle",
            "Bracci sospensione",
            "Barra stabilizzatrice",
            "Supporti"
        ],
        icon: "suspension"
    },

    brakes: {
        number: "04",
        category: "SICUREZZA",
        title: "Freni",
        description:
            "L'impianto frenante permette di rallentare e arrestare il veicolo.",
        function:
            "Trasforma l'energia cinetica dell'automobile in calore attraverso l'attrito tra pastiglie e dischi.",
        parts: [
            "Dischi",
            "Pastiglie",
            "Pinze",
            "Pompa freno",
            "Circuito idraulico",
            "ABS"
        ],
        icon: "brakes"
    },

    electrical: {
        number: "05",
        category: "ELETTRONICA",
        title: "Impianto elettrico",
        description:
            "L'impianto elettrico alimenta e coordina numerosi sistemi della vettura.",
        function:
            "Fornisce energia ai dispositivi elettrici ed elettronici e permette alle centraline di comunicare.",
        parts: [
            "Batteria",
            "Alternatore",
            "Centraline",
            "Cablaggi",
            "Sensori",
            "Attuatori"
        ],
        icon: "electrical"
    },

    wheels: {
        number: "06",
        category: "MOVIMENTO",
        title: "Ruote",
        description:
            "Le ruote rappresentano il punto di contatto tra la vettura e la strada.",
        function:
            "Trasmettono le forze al terreno permettendo accelerazione, frenata e sterzata.",
        parts: [
            "Pneumatico",
            "Cerchio",
            "Mozzo",
            "Cuscinetti"
        ],
        icon: "wheels"
    },

    body: {
        number: "07",
        category: "STRUTTURA",
        title: "Carrozzeria",
        description:
            "La carrozzeria protegge gli occupanti e contiene i principali sistemi della vettura.",
        function:
            "Garantisce protezione, rigidità strutturale e contribuisce all'aerodinamica.",
        parts: [
            "Telaio",
            "Pannelli",
            "Cofano",
            "Porte",
            "Parafanghi",
            "Tetto"
        ],
        icon: "body"
    }
};


/* =========================================================
   ICONE SVG
   ========================================================= */

const iconPaths = {
    engine: '<rect x="5" y="8" width="14" height="9" rx="1"/><path d="M8 8V5h6v3M3 11v4M21 11v4M9 17v3h6v-3"/>',
    transmission: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    suspension: '<path d="M8 3h8M8 21h8M12 3v3M12 18v3M8 6l8 2-8 2 8 2-8 2 8 2-8 1"/>',
    brakes: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
    electrical: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
    wheels: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
    body: '<path d="M3 15l2-5 3-3h8l3 3 2 5v3H3zM3 15h18M7 18v2M17 18v2"/>'
};

function svgIcon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || ""}</svg>`;
}


/* =========================================================
   ELEMENTI HTML
   ========================================================= */

const threeContainer = document.getElementById("threeContainer");
const loading = document.getElementById("loading");
const modelHint = document.getElementById("modelHint");

const componentsSection =
    document.getElementById("componentsSection");

const componentGrid =
    document.getElementById("componentGrid");

const componentDetail =
    document.getElementById("componentDetail");

const backToModel =
    document.getElementById("backToModel");

const closeDetail =
    document.getElementById("closeDetail");


/* =========================================================
   GENERAZIONE CARDS COMPONENTI
   ========================================================= */

function createComponentCards() {

    if (!componentGrid) return;

    componentGrid.innerHTML = "";

    Object.entries(components).forEach(([id, component], index) => {

        const card = document.createElement("article");

        card.className = "component-card";
        card.style.setProperty("--i", String(index));
        card.tabIndex = 0;
        card.setAttribute("role", "button");

        card.innerHTML = `
            <div class="component-card-number">
                ${component.number}
            </div>

            <div class="component-card-icon">
                ${svgIcon(component.icon)}
            </div>

            <div class="component-card-category">
                ${component.category}
            </div>

            <h3>
                ${component.title}
            </h3>

            <p>
                ${component.description}
            </p>

            <button class="component-button">
                SCOPRI
            </button>
        `;

        card.addEventListener("click", () => {
            showComponent(id);
        });

        card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                showComponent(id);
            }
        });

        componentGrid.appendChild(card);
    });
}

createComponentCards();


/* =========================================================
   THREE.JS
   ========================================================= */

if (!threeContainer) {
    console.error("Elemento #threeContainer non trovato.");
}


/* SCENA */

const scene = new THREE.Scene();

scene.background = new THREE.Color(0x080b10);

scene.fog = new THREE.Fog(0x080b10, 10, 40);


/* CAMERA */

const camera = new THREE.PerspectiveCamera(
    35,
    threeContainer.clientWidth / threeContainer.clientHeight,
    0.01,
    1000
);


/* RENDERER */

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true
});

renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
);

renderer.setSize(
    threeContainer.clientWidth,
    threeContainer.clientHeight
);

renderer.shadowMap.enabled = false;

renderer.shadowMap.type = THREE.PCFSoftShadowMap;

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

threeContainer.appendChild(renderer.domElement);


/* ENVIRONMENT MAP (riflessi realistici sulla carrozzeria) */

const pmrem = new THREE.PMREMGenerator(renderer);

/* Studio fotografico con softbox (vedi buildStudioEnvironment): riflessi netti e lunghi sulla vernice */

scene.environment = pmrem.fromScene(buildStudioEnvironment(), 0.02).texture;
scene.environmentIntensity = 1.0;


/* =========================================================
   CONTROLLI ORBITALI
   ========================================================= */

const controls = new OrbitControls(camera, renderer.domElement);

controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.enableZoom = false;
controls.enableRotate = false;
controls.autoRotate = true;
controls.autoRotateSpeed = reducedMotion ? 0.4 : 1.2;
controls.maxPolarAngle = Math.PI * 0.52;

/* =========================================================
   LUCI
   ========================================================= */

const ambientLight = new THREE.AmbientLight(
    0xffffff,
    0.25
);

scene.add(ambientLight);


/* Luce principale (key) */

const mainLight = new THREE.DirectionalLight(
    0xfff1e0,
    2.6
);

mainLight.position.set(
    5,
    8,
    6
);

mainLight.castShadow = false;

mainLight.shadow.mapSize.set(1024, 1024);
mainLight.shadow.bias = -0.0004;

scene.add(mainLight);


/* Luce di riempimento fredda (fill) */

const fillLight = new THREE.DirectionalLight(
    0x9db8ff,
    1.1
);

fillLight.position.set(
    -6,
    3,
    4
);

scene.add(fillLight);


/* Controluce rossa (rim) */

const rimLight = new THREE.DirectionalLight(
    0xff3b30,
    3.2
);

rimLight.position.set(
    -3,
    4,
    -8
);

scene.add(rimLight);


/* Lampo rosso per la scomposizione */

const burstLight = new THREE.PointLight(
    0xff3b30,
    0,
    14,
    1.5
);

scene.add(burstLight);


/* =========================================================
   MODELLO
   ========================================================= */

let carModel = null;

let modelLoaded = false;

let modelRotationEnabled = true;

let selectedObject = null;

let cameraAnimating = false;
let cameraTargetPosition = new THREE.Vector3();
let cameraLookTarget = new THREE.Vector3();

/* Stato animazioni cinematografiche */

let introStart = null;
let burstStart = null;
let stage = null;
let stageRing = null;
let baseTargetY = 0;

/* Texture radiale generata a canvas (alone luminoso e ombra a contatto) */

function makeRadialTexture(stops) {

    const size = 256;
    const canvas = document.createElement("canvas");

    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext("2d");
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);

    stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
}

/* Palco sotto l'auto: alone, ombra a contatto, griglia e anelli */

function buildStage(width, length, floorY) {

    stage = new THREE.Group();
    stage.position.y = floorY - 0.002;

    const radius = Math.max(width, length) * 1.6;

    /* Alone rosso del pavimento */

    const glow = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 64),
        new THREE.MeshBasicMaterial({
            map: makeRadialTexture([
                [0, "rgba(255,59,48,0.34)"],
                [0.35, "rgba(255,59,48,0.10)"],
                [1, "rgba(255,59,48,0)"]
            ]),
            transparent: true,
            depthWrite: false
        })
    );

    glow.rotation.x = -Math.PI / 2;
    stage.add(glow);

    /* Ombra a contatto */

    const contact = new THREE.Mesh(
        new THREE.PlaneGeometry(length * 1.25, width * 1.5),
        new THREE.MeshBasicMaterial({
            map: makeRadialTexture([
                [0, "rgba(0,0,0,0.9)"],
                [0.55, "rgba(0,0,0,0.45)"],
                [1, "rgba(0,0,0,0)"]
            ]),
            transparent: true,
            depthWrite: false
        })
    );

    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.001;
    stage.add(contact);

    /* Griglia tecnica sfumata */

    const grid = new THREE.GridHelper(radius * 2, 28, 0x3a414c, 0x20262e);

    grid.material.transparent = true;
    grid.material.opacity = 0.35;
    grid.material.depthWrite = false;
    grid.position.y = 0.002;

    stage.add(grid);

    /* Anello luminoso fisso e anello d'onda (scomposizione) */

    const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.58, radius * 0.585, 128),
        new THREE.MeshBasicMaterial({
            color: 0xff3b30,
            transparent: true,
            opacity: 0.55,
            depthWrite: false
        })
    );

    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.003;
    stage.add(ring);

    stageRing = new THREE.Mesh(
        new THREE.RingGeometry(0.97, 1, 128),
        new THREE.MeshBasicMaterial({
            color: 0xff3b30,
            transparent: true,
            opacity: 0,
            depthWrite: false
        })
    );

    stageRing.rotation.x = -Math.PI / 2;
    stageRing.position.y = 0.004;
    stageRing.userData.radius = radius;
    stage.add(stageRing);

    scene.add(stage);
}

/* =========================================================
   CREA PULSANTE SCOMPONI
   ========================================================= */

const decomposeButton = document.createElement("button");

decomposeButton.id = "decomposeButton";

decomposeButton.textContent = "Scomponi la vettura";

decomposeButton.className = "decompose-button";
decomposeButton.style.display = "none";

threeContainer.style.position = "relative";

threeContainer.appendChild(decomposeButton);

/* Strato per il lampo rosso della scomposizione */

const modelFlash = document.createElement("div");

modelFlash.className = "model-flash";
modelFlash.setAttribute("aria-hidden", "true");

if (threeContainer.parentElement) {
    threeContainer.parentElement.appendChild(modelFlash);
}


/* =========================================================
   CARICAMENTO GLB
   ========================================================= */

/* Alcuni modelli esportano i vetri come materiale opaco (bianco, ruvido):
   li trasformiamo in vetro fumé trasparente e lucido. I vetri già trasparenti restano come sono. */

function fixOpaqueGlass(material, done) {

    if (!material || done.has(material)) return;

    done.add(material);

    if (!/glass/i.test(material.name || "")) return;
    if (material.transparent || material.transmission > 0 || material.map) return;

    const hsl = material.color.getHSL({ h: 0, s: 0, l: 0 });
    const tinted = hsl.s > 0.3;

    if (!tinted) material.color.setHex(0x14181d);

    material.transparent = true;
    material.opacity = tinted ? 0.72 : 0.38;
    material.roughness = 0.04;
    material.metalness = 0;
    material.depthWrite = false;
    material.needsUpdate = true;
}

const loader = new GLTFLoader();

loader.load(

    vehicle.model,

    (gltf) => {

        carModel = gltf.scene;

        modelLoaded = true;


        /* ---------------------------------------------
           CALCOLO DIMENSIONI ORIGINALI
           --------------------------------------------- */

        const box = new THREE.Box3()
            .setFromObject(carModel);

        const size = box.getSize(
            new THREE.Vector3()
        );

        const center = box.getCenter(
            new THREE.Vector3()
        );


        /* ---------------------------------------------
           CENTRA IL MODELLO
           --------------------------------------------- */

        carModel.position.sub(center);


        /* ---------------------------------------------
           SCALA AUTOMATICA
           --------------------------------------------- */

        const maxDimension = Math.max(
            size.x,
            size.y,
            size.z
        );

        const desiredSize = 5.5;

        const scale =
            desiredSize / maxDimension;

        carModel.scale.setScalar(scale);


        /* ---------------------------------------------
           DOPO LA SCALA RICALCOLIAMO IL MODELLO
           --------------------------------------------- */

        const scaledBox = new THREE.Box3()
            .setFromObject(carModel);

        const scaledCenter =
            scaledBox.getCenter(
                new THREE.Vector3()
            );

        carModel.position.x -= scaledCenter.x;

        carModel.position.z -= scaledCenter.z;

        carModel.position.y -= scaledCenter.y;


        /* ---------------------------------------------
           ALZA LEGGERMENTE LA MACCHINA
           --------------------------------------------- */

        carModel.position.y = 0;


        /* ---------------------------------------------
           MATERIALI E OMBRE
           --------------------------------------------- */

        const fixedGlass = new Set();

        carModel.traverse((object) => {

            if (object.isMesh) {

                object.frustumCulled = true;

                [].concat(object.material).forEach((material) => fixOpaqueGlass(material, fixedGlass));

            }

        });


        scene.add(carModel);


        /* ---------------------------------------------
           PALCO (pavimento luminoso, ombra, anelli)
           --------------------------------------------- */

        const finalBox = new THREE.Box3().setFromObject(carModel);
        const finalSize = finalBox.getSize(new THREE.Vector3());

        buildStage(
            Math.min(finalSize.x, finalSize.z),
            Math.max(finalSize.x, finalSize.z),
            finalBox.min.y
        );

        mainLight.shadow.camera.left = -finalSize.x;
        mainLight.shadow.camera.right = finalSize.x;
        mainLight.shadow.camera.top = finalSize.z;
        mainLight.shadow.camera.bottom = -finalSize.z;
        mainLight.shadow.camera.updateProjectionMatrix();


        /* ---------------------------------------------
           CAMERA
           --------------------------------------------- */

        fitCameraToCar();

        baseTargetY = controls.target.y;
        introStart = clock.getElapsedTime();


        /* ---------------------------------------------
           NASCONDI LOADING
           --------------------------------------------- */

        if (loading) {
            loading.style.display = "none";
        }

        if (modelHint) {
            modelHint.textContent = "";
        }


        /* ---------------------------------------------
           MOSTRA PULSANTE
           --------------------------------------------- */

        decomposeButton.style.display = "inline-flex";

    },

    (progress) => {

        if (
            progress.total > 0 &&
            loading
        ) {

            const percentage =
                Math.round(
                    progress.loaded /
                    progress.total *
                    100
                );

            const label = loading.querySelector("span");

            if (label) {
                label.textContent = `Caricamento modello ${percentage}%`;
            }
        }

    },

    (error) => {

        console.error(
            "Errore caricamento modello:",
            error
        );

        if (loading) {

            const label = loading.querySelector("span");

            if (label) {
                label.textContent = "Impossibile caricare il modello 3D. Riprova più tardi.";
            }

        }

    }
);


/* =========================================================
   ADATTA CAMERA AL MODELLO
   ========================================================= */

function fitCameraToCar() {

    if (!carModel) return;


    const box = new THREE.Box3()
        .setFromObject(carModel);

    const size = box.getSize(
        new THREE.Vector3()
    );

    const center = box.getCenter(
        new THREE.Vector3()
    );


    const maxSize = Math.max(
        size.x,
        size.y,
        size.z
    );


    const fovRadians =
        camera.fov *
        Math.PI /
        180;


    let distance =
        maxSize /
        (2 * Math.tan(fovRadians / 2));


    /*
       Margine extra.
       Più alto = macchina più piccola.
       Più basso = macchina più grande.
    */

    distance *= 0.55;


    /*
       Consideriamo anche la larghezza
       dello schermo.
    */

    if (camera.aspect < 1) {
        distance *= 1.25;
    }


    camera.position.set(
        distance * 0.9,
        distance * 0.45,
        distance
    );


    /* Target un po' sotto il centro: l'auto sale nell'inquadratura e non finisce sotto il pulsante "Scomponi" */

    controls.target.copy(center);
    controls.target.y -= size.y * 0.22;
    controls.update();


    scene.fog.near = distance * 1.4;
    scene.fog.far = distance * 3.4;

    camera.near =
        Math.max(distance / 100, 0.01);

    camera.far =
        distance * 100;

    camera.updateProjectionMatrix();

    cameraAnimating = false;
}


/* =========================================================
   SCOMPONI MACCHINA
   ========================================================= */

decomposeButton.addEventListener(
    "click",
    () => {

        if (!modelLoaded) return;


        /*
           FERMA ROTAZIONE
        */

        modelRotationEnabled = false;
        controls.autoRotate = false;


        /*
           EFFETTO SCOMPOSIZIONE: lampo rosso, onda sul pavimento, zoom
        */

        burstStart = clock.getElapsedTime();

        if (modelFlash && !reducedMotion) {
            modelFlash.classList.remove("go");
            void modelFlash.offsetWidth;
            modelFlash.classList.add("go");
        }


        /*
           NASCONDI PULSANTE
        */

        decomposeButton.style.display =
            "none";


        /*
           NASCONDI HINT
        */

        if (modelHint) {
            modelHint.style.display =
                "none";
        }


        /*
           MOSTRA COMPONENTI
        */

        if (componentsSection) {

            componentsSection.style.display =
                "block";

            setTimeout(() => {

                componentsSection.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

            }, reducedMotion ? 100 : 750);

        }

    }
);


/* =========================================================
   MOSTRA COMPONENTE
   ========================================================= */

function showComponent(id) {

    const component =
        components[id];

    if (!component) return;


    /*
       RIEMPI DETTAGLI
    */

    const number =
        document.getElementById("detailNumber");

    const category =
        document.getElementById("detailCategory");

    const title =
        document.getElementById("detailTitle");

    const description =
        document.getElementById("detailDescription");

    const functionText =
        document.getElementById("detailFunction");

    const parts =
        document.getElementById("detailParts");

    const icon =
        document.getElementById("detailIcon");


    if (number)
        number.textContent =
            component.number;

    if (category)
        category.textContent =
            component.category;

    if (title)
        title.textContent =
            component.title;

    if (description)
        description.textContent =
            component.description;

    if (functionText)
        functionText.textContent =
            component.function;

    if (icon)
        icon.innerHTML =
            svgIcon(component.icon);


    /*
       LISTA PARTI
    */

    if (parts) {

        parts.innerHTML = "";

        component.parts.forEach(
            (part) => {

                const li =
                    document.createElement("li");

                li.textContent = part;
                li.style.setProperty("--i", String(parts.children.length));

                parts.appendChild(li);

            }
        );

    }


    /*
       EVIDENZIA EVENTUALI PARTI DEL MODELLO
    */

    const carText = document.getElementById("detailCar");
    const carBox = document.getElementById("detailCarBox");
    const carDetail = vehicle.details && vehicle.details[id];

    if (carText) carText.textContent = carDetail || "";
    if (carBox) carBox.style.display = carDetail ? "" : "none";

    showDetailModel(id);

    highlightModelPart(id);


    /*
       MOSTRA DETAIL
    */

    if (componentDetail) {

        componentDetail.style.display =
            "block";

        /* Riavvia la transizione di ingresso (slide/fade) */

        componentDetail.classList.remove("is-entering");
        void componentDetail.offsetWidth;
        componentDetail.classList.add("is-entering");

        setTimeout(() => {

            componentDetail.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

        }, 100);

    }

}


/* =========================================================
   VIEWER 3D DEL COMPONENTE
   ========================================================= */

const detailViewer = document.getElementById("detailViewer");
const detailPlaceholder = document.querySelector(".detail-image-placeholder");

let detailRenderer = null;
let detailScene = null;
let detailCamera = null;
let detailPivot = null;
let detailActive = false;
let detailBuilt = null;
let detailStage = null;
let detailId = null;
let detailTime = 0;
let detailLastElapsed = 0;

const legendBox = document.getElementById("viewerLegend");
const legendName = document.getElementById("legendName");
const legendInfo = document.getElementById("legendInfo");

let detailKey = null;

/* Stanza scura con pannelli luminosi (softbox), usata solo per i riflessi */

function buildStudioEnvironment() {

    const env = new THREE.Scene();
    const roomGeo = new THREE.BoxGeometry(1, 1, 1);
    const room = new THREE.Mesh(
        roomGeo,
        new THREE.MeshBasicMaterial({ color: 0x3a3e46, side: THREE.BackSide })
    );

    room.scale.set(20, 12, 20);
    room.position.y = 4;
    env.add(room);

    /* Pavimento più scuro: i metalli riflettono un orizzonte credibile */

    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 20),
        new THREE.MeshBasicMaterial({ color: 0x121317 })
    );

    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.9;
    env.add(floor);

    const panels = [
        /* [x, y, z, larghezza, altezza, intensità, colore] */
        [0, 9.5, 0, 9, 5, 7, 0xffffff],
        [-9.5, 3, 1, 2, 7, 4, 0xdfe8ff],
        [9.5, 3, -1, 2, 7, 3.5, 0xfff0e0],
        [0, 2.5, 9.5, 7, 2.2, 2.2, 0xffffff],
        [-3, 1.5, -9.5, 4, 1.2, 2.5, 0xff4a3a]
    ];

    panels.forEach((pn) => {
        const material = new THREE.MeshBasicMaterial({ color: pn[6], side: THREE.DoubleSide });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(pn[3], pn[4]), material);

        material.color.multiplyScalar(pn[5]);
        panel.position.set(pn[0], pn[1], pn[2]);
        panel.lookAt(0, 0, 0);
        env.add(panel);
    });

    return env;
}

function initDetailViewer() {

    if (detailRenderer || !detailViewer) return;

    detailRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    detailRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    detailRenderer.outputColorSpace = THREE.SRGBColorSpace;
    detailRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    detailRenderer.toneMappingExposure = 1.1;
    detailRenderer.shadowMap.enabled = true;
    detailRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    detailViewer.appendChild(detailRenderer.domElement);
    observeDetailViewer();

    detailScene = new THREE.Scene();
    detailCamera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);

    /* Environment da studio fotografico: riflessi netti dei softbox sui metalli */

    const detailPmrem = new THREE.PMREMGenerator(detailRenderer);

    detailScene.environment = detailPmrem.fromScene(buildStudioEnvironment(), 0.02).texture;
    detailScene.environmentIntensity = 1.0;
    detailPmrem.dispose();

    /* Luci a tre punti: la principale proietta le ombre (inquadrata in showDetailModel) */

    detailScene.add(new THREE.HemisphereLight(0xdfe6f2, 0x15171b, 0.25));

    detailKey = new THREE.DirectionalLight(0xfff1e0, 2.6);
    detailKey.position.set(5, 8, 6);
    detailKey.castShadow = true;
    detailKey.shadow.mapSize.set(2048, 2048);
    detailKey.shadow.radius = 4;
    detailKey.shadow.bias = -0.0004;
    detailScene.add(detailKey);
    detailScene.add(detailKey.target);

    const fill = new THREE.DirectionalLight(0x9db8ff, 0.8);
    fill.position.set(-6, 3, 4);
    detailScene.add(fill);

    const rim = new THREE.DirectionalLight(0xff3b30, 1.6);
    rim.position.set(-3, 4, -8);
    detailScene.add(rim);

    /* Piedistallo: disco luminoso, griglia sottile e anello rosso (scalati in showDetailModel) */

    detailStage = new THREE.Group();

    const disc = new THREE.Mesh(
        new THREE.CircleGeometry(1, 64),
        new THREE.MeshBasicMaterial({
            map: makeRadialTexture([
                [0, "rgba(255,59,48,0.30)"],
                [0.5, "rgba(255,59,48,0.08)"],
                [1, "rgba(255,59,48,0)"]
            ]),
            transparent: true,
            depthWrite: false
        })
    );

    disc.rotation.x = -Math.PI / 2;
    detailStage.add(disc);

    const detailGrid = new THREE.GridHelper(2, 16, 0x3a414c, 0x20262e);

    detailGrid.material.transparent = true;
    detailGrid.material.opacity = 0.3;
    detailGrid.material.depthWrite = false;
    detailGrid.position.y = 0.002;
    detailStage.add(detailGrid);

    const detailRing = new THREE.Mesh(
        new THREE.RingGeometry(0.69, 0.7, 96),
        new THREE.MeshBasicMaterial({
            color: 0xff3b30,
            transparent: true,
            opacity: 0.6,
            depthWrite: false
        })
    );

    detailRing.rotation.x = -Math.PI / 2;
    detailRing.position.y = 0.003;
    detailStage.add(detailRing);

    /* Piano trasparente che riceve solo l'ombra del pezzo */

    const shadowCatcher = new THREE.Mesh(
        new THREE.CircleGeometry(1.4, 64),
        new THREE.ShadowMaterial({ opacity: 0.55, depthWrite: false })
    );

    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0.004;
    shadowCatcher.receiveShadow = true;
    detailStage.add(shadowCatcher);

    detailStage.visible = false;
    detailScene.add(detailStage);
}

let detailObserver = null;

function observeDetailViewer() {

    if (detailObserver || !detailViewer || !("ResizeObserver" in window)) return;

    detailObserver = new ResizeObserver(() => resizeDetailViewer());
    detailObserver.observe(detailViewer);
}

function resizeDetailViewer() {

    if (!detailRenderer || !detailViewer) return;

    const width = detailViewer.clientWidth;
    const height = detailViewer.clientHeight;

    if (!width || !height) return;

    detailRenderer.setSize(width, height);
    detailCamera.aspect = width / height;
    detailCamera.updateProjectionMatrix();
}

/* Prima cerca per nome della mesh o del materiale, poi per nome degli antenati */

function collectMeshes(regex) {

    const own = [];
    const withAncestors = [];

    carModel.updateMatrixWorld(true);

    carModel.traverse((object) => {

        if (!object.isMesh || object.isSkinnedMesh) return;

        if (!regex) {
            own.push(object);
            return;
        }

        const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];

        if (
            regex.test(object.name || "") ||
            materials.some((m) => m && regex.test(m.name || ""))
        ) {
            own.push(object);
            return;
        }

        for (let n = object.parent; n && n !== carModel; n = n.parent) {
            if (regex.test(n.name || "")) {
                withAncestors.push(object);
                return;
            }
        }
    });

    return own.length ? own : withAncestors;
}

function showDetailModel(id) {

    detailActive = false;
    detailBuilt = null;
    detailId = id;

    /* Contagiri e tachimetro solo sulla scheda "Motore" */
    const dash = document.getElementById("engineDash");

    if (dash) dash.hidden = id !== "engine";

    if (legendBox) legendBox.classList.remove("visible");
    if (detailStage) detailStage.visible = false;

    if (detailPivot && detailScene) {
        detailScene.remove(detailPivot);
        detailPivot = null;
    }

    if (detailPlaceholder) detailPlaceholder.style.display = "grid";
    if (detailViewer) detailViewer.style.display = "none";

    if (!carModel || !detailViewer) return;

    const group = new THREE.Group();

    let built = null;

    if (id === "body") {

        /* Carrozzeria: mesh reali della vettura */

        collectMeshes(null).forEach((mesh) => {
            const copy = mesh.clone(false);
            mesh.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
            group.add(copy);
        });

    } else {

        built = buildComponent(id, vehicle.build);

        if (!built) return;

        group.add(built);
    }

    if (!group.children.length) return;

    initDetailViewer();

    detailViewer.style.display = "block";
    if (detailPlaceholder) detailPlaceholder.style.display = "none";

    /* Ingombro: unione dei box su un ciclo di animazione, così il pezzo resta centrato mentre si muove */

    const update = built && built.userData && typeof built.userData.update === "function"
        ? built.userData.update
        : null;

    const box = new THREE.Box3();
    const sample = new THREE.Box3();

    for (let i = 0; i < (update ? 12 : 1); i++) {
        if (update) update(i * 0.5);
        box.union(sample.setFromObject(group));
    }

    if (update) update(0);

    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    group.children.forEach((child) => child.position.sub(center));

    detailPivot = new THREE.Group();
    detailPivot.add(group);
    detailPivot.rotation.y = id === "wheels" || id === "brakes" ? 0.7 : -0.5;
    detailScene.add(detailPivot);

    resizeDetailViewer();

    /* Distanza: la sfera che contiene il pezzo deve stare nel campo visivo sia in altezza sia in larghezza.
       Fattore < 1: la sfera sul box è larga, il pezzo reale resta comunque dentro e riempie meglio il riquadro */

    const radius = Math.max(size.length() / 2, 0.01);
    const vFov = (detailCamera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * detailCamera.aspect);
    const maxSize = Math.max(size.x, size.y, size.z) || 1;
    const distance = (radius / Math.sin(Math.min(vFov, hFov) / 2)) * 0.88;

    detailCamera.position.set(distance * 0.55, distance * 0.3, distance * 0.78);
    detailCamera.near = distance / 100;
    detailCamera.far = distance * 100;
    detailCamera.lookAt(0, 0, 0);
    detailCamera.updateProjectionMatrix();

    /* Piedistallo sotto il componente */

    if (detailStage) {
        const stageRadius = Math.max(size.x, size.z, maxSize * 0.6) * 1.15;

        detailStage.scale.set(stageRadius, 1, stageRadius);
        detailStage.position.y = -size.y / 2 - maxSize * 0.01;
        detailStage.visible = true;
    }

    /* Ombre: camera della luce principale stretta sulla sfera del pezzo (massima definizione) */

    if (detailKey) {
        const shadowCam = detailKey.shadow.camera;
        const r = radius * 1.05;

        detailKey.position.set(5, 8, 6).normalize().multiplyScalar(radius * 4);
        detailKey.target.position.set(0, 0, 0);
        shadowCam.left = -r;
        shadowCam.right = r;
        shadowCam.top = r;
        shadowCam.bottom = -r;
        shadowCam.near = radius * 0.5;
        shadowCam.far = radius * 9;
        shadowCam.updateProjectionMatrix();
        detailKey.shadow.normalBias = radius * 0.006;
    }

    /* Riferimento al gruppo costruito: eventuale animazione interna */

    detailBuilt = built && built.userData && typeof built.userData.update === "function" ? built : null;

    /* Legenda animata sotto il viewer */

    const component = components[id];

    if (legendBox) {
        if (legendName) legendName.textContent = component ? component.title : "Componente";
        if (legendInfo) {
            legendInfo.textContent = id === "engine"
                ? "Tieni premuto W per avviare e dare gas"
                : detailBuilt ? "Modello animato" : "Modello 3D";
        }

        legendBox.classList.remove("visible");
        void legendBox.offsetWidth;
        legendBox.classList.add("visible");
    }

    detailActive = true;
}


/* =========================================================
   EVIDENZIA COMPONENTI DEL MODELLO
   ========================================================= */

function highlightModelPart(componentId) {

    if (!carModel) return;

    /* =====================================================
       RIPRISTINA IL MATERIALE PRECEDENTE
       ===================================================== */

    carModel.traverse((object) => {

        if (!object.isMesh || !object.material) return;

        if (object.userData.originalMaterial) {

            object.material =
                object.userData.originalMaterial;

            delete object.userData.originalMaterial;
        }

    });

}


/* =========================================================
   TORNA ALLA MACCHINA
   ========================================================= */

if (backToModel) {

    backToModel.addEventListener(
        "click",
        () => {

            if (componentsSection) {

                componentsSection.style.display =
                    "none";

            }

            if (componentDetail) {

                componentDetail.style.display =
                    "none";

            }


            /*
               RIAVVIA ROTAZIONE
            */

            modelRotationEnabled = true;
            controls.autoRotate = true;

            selectedObject = null;

            cameraAnimating = false;

            detailActive = false;
            burstStart = null;

            if (carModel) {
                carModel.traverse((object) => {
                    if (
                        object.isMesh &&
                        object.userData.originalMaterial
                    ) {
                        object.material = object.userData.originalMaterial;

                        delete object.userData.originalMaterial;
                    }
                });
            }

            fitCameraToCar();
            /*
               RIAPPARE IL PULSANTE
            */

            decomposeButton.style.display =
                "inline-flex";


            if (modelHint) {

                modelHint.style.display =
                    "block";

            }


            /*
               RIPORTA ALLA MACCHINA
            */

            threeContainer.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

        }
    );

}


/* =========================================================
   CHIUDI DETTAGLI
   ========================================================= */

if (closeDetail) {

    closeDetail.addEventListener(
        "click",
        () => {

            if (componentDetail) {

                componentDetail.style.display =
                    "none";

            }

            detailActive = false;

            /*
               Torniamo ai componenti
            */

            if (componentsSection) {

                componentsSection.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

            }

        }
    );

}


/* =========================================================
   RESIZE
   ========================================================= */

window.addEventListener(
    "resize",
    () => {

        if (!threeContainer) return;


        const width =
            threeContainer.clientWidth;

        const height =
            threeContainer.clientHeight;


        if (height === 0) return;


        camera.aspect =
            width / height;

        camera.updateProjectionMatrix();


        renderer.setSize(
            width,
            height
        );


        renderer.setPixelRatio(
            Math.min(
                window.devicePixelRatio,
                2
            )
        );


        /*
           Ricalcoliamo la distanza
           della camera quando cambia
           la dimensione della finestra.
        */

        if (carModel) {
            fitCameraToCar();
        }

        resizeDetailViewer();

    }
);


/* =========================================================
   SUONO DEL MOTORE (tasto W sulla scheda "Motore")
   Premuto = avviamento e gas, rilasciato = minimo.
   Registrazioni reali da sounds/auto<N>/ (idle.mp3, rev.mp3, start.mp3, stop.mp3);
   se mancano, il suono è sintetizzato in base al motore dell'auto (engineSound.js).
   ========================================================= */

const engineSound = createEngineSound(vehicle.build, `sounds/${autoFolder}`);

function isTypingTarget(target) {
    return target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

window.addEventListener("keydown", (event) => {

    if (event.code !== "KeyW" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    if (!detailActive || detailId !== "engine") return;

    engineSound.press();
});

window.addEventListener("keyup", (event) => {
    if (event.code === "KeyW") engineSound.release();
});

/* Finestra in secondo piano: niente gas bloccato né motore acceso */

window.addEventListener("blur", () => engineSound.release());

document.addEventListener("visibilitychange", () => {
    if (document.hidden) engineSound.stop();
});


/* =========================================================
   STRUMENTI: CONTAGIRI E TACHIMETRO (scheda "Motore")
   Quadranti SVG generati qui; le lancette leggono giri e
   velocità simulati da engineSound a ogni fotogramma.
   ========================================================= */

const engineDash = document.getElementById("engineDash");
const dashBody = document.getElementById("dashBody");
const dashGear = document.getElementById("dashGear");
const dashThrottle = document.getElementById("dashThrottle");
const tachGear = document.getElementById("tachGear");

/* ===== STILE DEGLI STRUMENTI DI OGNI AUTO =====
   Ricostruisce l'aspetto del cruscotto reale di ogni vettura:
   - layout: "twin" = tachimetro e contagiri affiancati,
     "single" = contagiri centrale grande con marcia e velocità in digitale
   - start/sweep: angolo di partenza e ampiezza della scala (gradi)
   - bezel: cornice ("tube" = cannocchiale Alfa, "flat" = schermo digitale,
     "alu" = alluminio zigrinato, "hex" = esagono, "ring" = anello metallico)
   - needle: "classic" affusolata, "line" lancetta digitale, "baton" sottile con contrappeso
   - fill: arco luminoso che segue la lancetta; glass: riflesso del vetro
   - leds: luci di cambiata; face: quadrante [centro, metà, bordo]
   - mode: modalità di guida mostrata sul cruscotto */

const DASH_THEMES = {

    /* Alfa Romeo 33 Stradale: due "cannocchiali" profondi, numeri bianchi corsivi, lancette rosse */
    "01": {
        name: "alfa", layout: "twin", mode: "RACE", start: 140, sweep: 260,
        bezel: "tube", needle: "classic", fill: false, glass: true, leds: true,
        face: ["#17191c", "#0a0b0d", "#030304"]
    },

    /* Maserati MC20: schermo digitale, quadranti sottili con arco blu */
    "02": {
        name: "mc20", layout: "twin", mode: "CORSA", start: 135, sweep: 270,
        bezel: "flat", needle: "line", fill: true, glass: false, leds: true,
        face: ["#0f1a2b", "#070c15", "#03050a"],
        fillColors: ["#9cc2ff", "#3f7fe8", "#1f5bd6"]
    },

    /* Pagani Utopia: strumenti analogici da orologeria, alluminio zigrinato, lancette dorate */
    "03": {
        name: "pagani", layout: "twin", mode: "SPORT", start: 135, sweep: 270,
        bezel: "alu", needle: "baton", fill: false, glass: true, leds: false,
        face: ["#2b2c2f", "#1b1c1e", "#0e0f10"]
    },

    /* Lamborghini Revuelto: contagiri centrale in cornice esagonale, arco giallo */
    "04": {
        name: "lambo", layout: "single", mode: "CORSA", start: 150, sweep: 240,
        bezel: "hex", needle: "line", fill: true, glass: false, leds: false,
        face: ["#141414", "#090909", "#000000"],
        fillColors: ["#fff6a0", "#ffd400", "#ffae00"]
    },

    /* Lexus LFA: contagiri digitale centrale con anello metallico,
       il quadrante si accende quando è ora di cambiare marcia */
    "05": {
        name: "lfa", layout: "single", mode: "SPORT", start: 135, sweep: 270,
        bezel: "ring", needle: "line", fill: false, glass: true, leds: false,
        face: ["#141519", "#08090b", "#020203"]
    },

    /* Ferrari Daytona SP3: contagiri centrale a fondo giallo, numeri neri, zona rossa */
    "06": {
        name: "ferrari", layout: "single", mode: "RACE", start: 135, sweep: 270,
        bezel: "flat", needle: "classic", fill: false, glass: false, leds: true,
        face: ["#ffe45c", "#f7cc0a", "#d8a800"]
    }
};

const dashTheme = DASH_THEMES[carId] || DASH_THEMES["01"];
const singleDial = dashTheme.layout === "single";

if (engineDash) {
    engineDash.dataset.theme = dashTheme.name;
    engineDash.dataset.layout = dashTheme.layout;

    setText("dashMode", dashTheme.mode);
    setText("dashModel", `${vehicle.brand} ${vehicle.name}`);
    setText("dashEngine", vehicle.engine);

    /* Con un solo quadrante il numero al centro è la velocità */
    if (singleDial) setText("tachUnit", "km/h");
}

function gaugePoint(r, deg) {
    const a = (deg * Math.PI) / 180;
    return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
}

function gaugeArc(r, from, to) {
    const [x0, y0] = gaugePoint(r, from);
    const [x1, y1] = gaugePoint(r, to);
    const large = to - from > 180 ? 1 : 0;
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/* Poligono regolare (cornice esagonale) */

function gaugePolygon(r, sides, rotation) {

    const points = [];

    for (let i = 0; i < sides; i++) {
        const [x, y] = gaugePoint(r, rotation + (360 / sides) * i);
        points.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }

    return points.join(" ");
}

/* Cornice e quadrante secondo il tipo di bezel */

function gaugeBezel(id, type) {

    const face = `url(#${id}-face)`;

    if (type === "tube") {

        /* Cannocchiale: tubo scuro e profondo con bordino cromato */
        return `<circle cx="100" cy="100" r="99" fill="url(#${id}-bezel)"/>
            <circle cx="100" cy="100" r="96.5" fill="none" stroke="url(#${id}-chrome)" stroke-width="2"/>
            <circle cx="100" cy="100" r="95" fill="${face}"/>
            <circle cx="100" cy="100" r="90" fill="none" stroke="url(#${id}-well)" stroke-width="10"/>`;
    }

    if (type === "flat") {

        /* Schermo digitale: nessuna cornice fisica, solo un filo luminoso */
        return `<circle cx="100" cy="100" r="99" fill="${face}"/>
            <circle class="gauge-rim" cx="100" cy="100" r="98.5"/>`;
    }

    if (type === "alu") {

        /* Alluminio tornito: bordo zigrinato, smusso lucido, quadrante guilloché */
        let rings = "";

        for (let r = 16; r <= 88; r += 4) {
            rings += `<circle cx="100" cy="100" r="${r}" fill="none" stroke="#fff" stroke-opacity="0.035" stroke-width="0.6"/>`;
        }

        return `<circle cx="100" cy="100" r="99" fill="url(#${id}-alu)"/>
            <circle cx="100" cy="100" r="97.4" fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="0.7 0.9"/>
            <circle cx="100" cy="100" r="93" fill="none" stroke="url(#${id}-chrome)" stroke-width="2.4"/>
            <circle cx="100" cy="100" r="91.8" fill="${face}"/>
            ${rings}`;
    }

    if (type === "hex") {

        /* Esagono con punte a destra e sinistra, quadrante rotondo dentro:
           le punte escono un po' dal riquadro (svg con overflow visibile) */
        return `<polygon class="gauge-hex" points="${gaugePolygon(113, 6, 0)}"/>
            <polygon class="gauge-hex-inner" points="${gaugePolygon(106, 6, 0)}"/>
            <circle cx="100" cy="100" r="88" fill="${face}"/>`;
    }

    if (type === "ring") {

        /* Anello metallico spesso attorno allo schermo */
        return `<circle cx="100" cy="100" r="99" fill="#050506"/>
            <circle cx="100" cy="100" r="93.5" fill="none" stroke="url(#${id}-chrome)" stroke-width="10"/>
            <circle cx="100" cy="100" r="93.5" fill="none" stroke="#000" stroke-opacity="0.35" stroke-width="0.6"/>
            <circle cx="100" cy="100" r="88.5" fill="${face}"/>`;
    }

    /* Predefinito: cornice metallica con vignettatura */
    return `<circle cx="100" cy="100" r="99" fill="url(#${id}-bezel)"/>
        <circle cx="100" cy="100" r="94" fill="${face}"/>
        <circle class="gauge-rim" cx="100" cy="100" r="93.5"/>
        <circle cx="100" cy="100" r="91" fill="none" stroke="url(#${id}-well)" stroke-width="5"/>`;
}

/* Forma della lancetta (disegnata verso destra, ruotata attorno al centro) */

function gaugeNeedleShape(type) {

    if (type === "line") {
        /* Lancetta digitale: segmento luminoso che non arriva al centro */
        return `<polygon points="126,98.8 184,99.5 188,100 184,100.5 126,101.2"/>`;
    }

    if (type === "baton") {
        /* Bastoncino sottile con contrappeso tondo */
        return `<polygon points="80,100 100,98.3 177,99.6 180,100 177,100.4 100,101.7"/>
            <circle cx="83" cy="100" r="4.2"/>`;
    }

    return `<polygon points="84,100 100,96.6 176,99.4 179,100 176,100.6 100,103.4"/>`;
}

/* max: fondo scala; major/minor: passo delle tacche; label: testo della tacca;
   danger: valore da cui parte la zona rossa (null = nessuna); id: prefisso univoco;
   theme: stile dell'auto (DASH_THEMES) */

function buildGauge(container, opts) {

    const svg = container.querySelector("svg");
    const id = opts.id;
    const T = opts.theme;
    const start = T.start;
    const end = T.start + T.sweep;
    const angleOf = (v) => start + (clampValue(v, 0, opts.max) / opts.max) * T.sweep;
    const fillColors = T.fillColors || ["#ffb3ad", "#ff5a4f", "#ff1f12"];
    const analog = T.needle !== "line";
    let html = "";

    container.dataset.needle = T.needle;
    container.dataset.bezel = T.bezel;

    /* Sfumature: cornice, quadrante, arco di avanzamento, metallo, riflesso del vetro */

    html += `<defs>
        <linearGradient id="${id}-bezel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#6b7480"/>
            <stop offset="0.45" stop-color="#1b2027"/>
            <stop offset="1" stop-color="#454d58"/>
        </linearGradient>
        <radialGradient id="${id}-face" cx="0.5" cy="0.42" r="0.6">
            <stop offset="0" stop-color="${T.face[0]}"/>
            <stop offset="0.75" stop-color="${T.face[1]}"/>
            <stop offset="1" stop-color="${T.face[2]}"/>
        </radialGradient>
        <linearGradient id="${id}-fill" gradientUnits="userSpaceOnUse" x1="20" y1="0" x2="180" y2="0">
            <stop offset="0" stop-color="${fillColors[0]}"/>
            <stop offset="0.6" stop-color="${fillColors[1]}"/>
            <stop offset="1" stop-color="${fillColors[2]}"/>
        </linearGradient>
        <linearGradient id="${id}-well" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#000" stop-opacity="0.95"/>
            <stop offset="0.55" stop-color="#000" stop-opacity="0.2"/>
            <stop offset="1" stop-color="#8a94a3" stop-opacity="0.35"/>
        </linearGradient>
        <linearGradient id="${id}-chrome" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stop-color="#f6f8fa"/>
            <stop offset="0.22" stop-color="#8d959f"/>
            <stop offset="0.45" stop-color="#e4e8ec"/>
            <stop offset="0.62" stop-color="#5c646e"/>
            <stop offset="0.8" stop-color="#cfd5db"/>
            <stop offset="1" stop-color="#6f7781"/>
        </linearGradient>
        <linearGradient id="${id}-alu" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#d9dde1"/>
            <stop offset="0.3" stop-color="#9aa1a8"/>
            <stop offset="0.5" stop-color="#e8ebee"/>
            <stop offset="0.75" stop-color="#7d848b"/>
            <stop offset="1" stop-color="#c3c8cd"/>
        </linearGradient>
        <linearGradient id="${id}-glass" x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0.2"/>
            <stop offset="0.55" stop-color="#fff" stop-opacity="0.04"/>
            <stop offset="1" stop-color="#fff" stop-opacity="0"/>
        </linearGradient>
        <filter id="${id}-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.6"/>
        </filter>
        <filter id="${id}-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.2" result="b"/>
            <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
    </defs>`;

    html += gaugeBezel(id, T.bezel);

    /* Lampo del quadrante alla cambiata (visibile solo dove previsto dal CSS) */
    html += `<circle class="gauge-flash" cx="100" cy="100" r="88"/>`;

    html += `<path class="gauge-track" d="${gaugeArc(84, start, end)}"/>`;

    if (opts.danger !== null) {
        html += `<path class="gauge-danger" d="${gaugeArc(84, angleOf(opts.danger), end)}"/>`;
    }

    if (T.fill) {
        html += `<path class="gauge-fill" stroke="url(#${id}-fill)" filter="url(#${id}-glow)" pathLength="100" stroke-dasharray="0 1000" d="${gaugeArc(84, start, end)}"/>`;
    }

    /* Tacche: grandi sui valori principali, medie a metà, piccole le altre */

    for (let v = 0; v <= opts.max + 0.001; v += opts.minor) {

        const major = Math.abs(v / opts.major - Math.round(v / opts.major)) < 0.001;
        const half = !major && Math.abs((2 * v) / opts.major - Math.round((2 * v) / opts.major)) < 0.001;
        const a = angleOf(v);
        const [x0, y0] = gaugePoint(major ? 68 : half ? 72 : 75, a);
        const [x1, y1] = gaugePoint(79, a);
        const hot = opts.danger !== null && v >= opts.danger;
        const cls = `gauge-tick${major ? " is-major" : half ? " is-half" : ""}${hot ? " is-hot" : ""}`;

        html += `<line class="${cls}" x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x1.toFixed(2)}" y2="${y1.toFixed(2)}"/>`;

        if (major) {
            const [lx, ly] = gaugePoint(56, a);
            html += `<text class="gauge-label${hot ? " is-hot" : ""}" x="${lx.toFixed(2)}" y="${ly.toFixed(2)}">${opts.label(v)}</text>`;
        }
    }

    /* Con la lancetta digitale il centro è occupato da marcia e velocità: unità in basso */
    if (opts.unit) html += `<text class="gauge-unit" x="100" y="${singleDial && T.needle === "line" ? 170 : 74}">${opts.unit}</text>`;

    /* Lancetta: le analogiche hanno ombra e perno centrale, quella digitale no */

    const shape = gaugeNeedleShape(T.needle);

    if (analog) {
        html += `<g class="gauge-needle-shadow" filter="url(#${id}-shadow)">${shape}</g>`;
    }

    html += `<g class="gauge-needle" filter="url(#${id}-glow)">${shape}</g>`;

    if (analog) {
        html += `<circle class="gauge-cap" cx="100" cy="100" r="9"/>`;
        html += `<circle class="gauge-cap-dot" cx="100" cy="100" r="3"/>`;
    }

    /* Riflesso del vetro: falce chiara in alto a sinistra */

    if (T.glass) {
        html += `<path class="gauge-glass" fill="url(#${id}-glass)" d="M 14 100 A 86 86 0 0 1 186 100 A 98 70 0 0 0 14 100 Z"/>`;
    }

    svg.innerHTML = html;

    return {
        root: container,
        needle: svg.querySelector(".gauge-needle"),
        needleShadow: svg.querySelector(".gauge-needle-shadow"),
        fill: svg.querySelector(".gauge-fill"),
        value: container.querySelector("strong"),
        angleOf,
        max: opts.max,
        shown: -1
    };
}

function clampValue(v, min, max) {
    return Math.min(Math.max(v, min), max);
}

const tachMax = Math.ceil((engineSound.redline + 1000) / 1000) * 1000;
const speedMax = Math.ceil((engineSound.vmax + 10) / 40) * 40;

const speedGauge = engineDash ? buildGauge(document.getElementById("speedGauge"), {
    id: "speedG",
    theme: dashTheme,
    max: speedMax,
    major: 40,
    minor: 10,
    label: (v) => String(v),
    unit: "",
    danger: null
}) : null;

const tachGauge = engineDash ? buildGauge(document.getElementById("tachGauge"), {
    id: "tachG",
    theme: dashTheme,
    max: tachMax,
    major: 1000,
    minor: 250,
    label: (v) => String(v / 1000),
    unit: "RPM x1000",
    danger: engineSound.redline
}) : null;

/* Luci di cambiata: si accendono da sinistra verso il limitatore */

const SHIFT_LEDS = 10;
const shiftLights = document.getElementById("shiftLights");
const shiftLeds = [];

if (shiftLights && dashTheme.leds) {
    for (let i = 0; i < SHIFT_LEDS; i++) {
        const led = document.createElement("i");
        led.className = i < 4 ? "led-green" : i < 7 ? "led-yellow" : "led-red";
        shiftLights.appendChild(led);
        shiftLeds.push(led);
    }
} else if (shiftLights) {
    shiftLights.hidden = true;
}

/* display: numero mostrato al centro (se diverso dal valore della lancetta) */

function setGauge(gauge, value, wobble, display) {

    const angle = (gauge.angleOf(value) + (wobble || 0)).toFixed(2);

    gauge.needle.setAttribute("transform", `rotate(${angle} 100 100)`);

    /* L'ombra resta spostata verso il basso: la lancetta "galleggia" sul quadrante */
    if (gauge.needleShadow) {
        gauge.needleShadow.setAttribute("transform", `translate(2.5 4) rotate(${angle} 100 100)`);
    }

    if (gauge.fill) {
        gauge.fill.setAttribute("stroke-dasharray", `${((clampValue(value, 0, gauge.max) / gauge.max) * 100).toFixed(2)} 1000`);
        gauge.fill.style.opacity = value > 0.5 ? 1 : 0;
    }

    const shown = Math.round(display === undefined ? value : display);

    if (shown !== gauge.shown) {
        gauge.shown = shown;
        gauge.value.textContent = shown;
    }
}

function updateEngineDash() {

    if (!engineDash || engineDash.hidden) return;

    const rpm = engineSound.rpm;
    const ratio = rpm / engineSound.redline;
    const atLimit = ratio >= 0.96;

    /* Vibrazioni: lievi col motore acceso, crescono oltre il 40% della velocità massima */

    const v = engineSound.speed / engineSound.vmax;
    let shake = 0;

    if (!reducedMotion && engineSound.running) {
        shake = 0.05 + Math.pow(clampValue((v - 0.4) / 0.6, 0, 1), 1.5) + (atLimit ? 0.12 : 0);
    }

    const time = performance.now() / 1000;
    const freq = 16 + v * 24;
    const sx = (Math.sin(time * freq) * 0.6 + Math.sin(time * freq * 2.3 + 1.3) * 0.4 + (Math.random() - 0.5) * 0.5) * shake * 3;
    const sy = (Math.sin(time * freq * 1.7 + 0.5) * 0.6 + Math.sin(time * freq * 3.1) * 0.4 + (Math.random() - 0.5) * 0.5) * shake * 2.2;
    const sr = Math.sin(time * freq * 0.9 + 2) * shake * 0.35;

    dashBody.style.setProperty("--shake-x", `${sx.toFixed(2)}px`);
    dashBody.style.setProperty("--shake-y", `${sy.toFixed(2)}px`);
    dashBody.style.setProperty("--shake-r", `${sr.toFixed(3)}deg`);

    /* Quadrante unico: la lancetta segna i giri, il numero al centro la velocità */
    setGauge(tachGauge, rpm, (Math.random() - 0.5) * shake * 1.4, singleDial ? engineSound.speed : undefined);
    setGauge(speedGauge, engineSound.speed, (Math.random() - 0.5) * shake * 1.4);

    tachGauge.root.classList.toggle("is-redline", atLimit);
    engineDash.classList.toggle("is-running", engineSound.running);

    const lit = Math.round(clampValue((ratio - 0.55) / (0.96 - 0.55), 0, 1) * SHIFT_LEDS);

    shiftLeds.forEach((led, i) => led.classList.toggle("is-on", i < lit));

    if (shiftLights) shiftLights.classList.toggle("is-flash", atLimit);

    const gearText = engineSound.running ? String(engineSound.gear) : "N";

    if (dashGear.textContent !== gearText) dashGear.textContent = gearText;
    if (tachGear && tachGear.textContent !== gearText) tachGear.textContent = gearText;

    dashThrottle.classList.toggle("is-on", Boolean(engineSound.throttle));
}

/* Pulsante "Gas" per mouse e touch: tieni premuto come il tasto W */

if (dashThrottle) {

    dashThrottle.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        dashThrottle.setPointerCapture(event.pointerId);
        engineSound.press();
    });

    ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => {
        dashThrottle.addEventListener(type, () => engineSound.release());
    });

    dashThrottle.addEventListener("contextmenu", (event) => event.preventDefault());
}


/* =========================================================
   ANIMAZIONE
   ========================================================= */

function animate() {

    requestAnimationFrame(animate);

    /* =====================================================
       ROTAZIONE AUTOMATICA
       ===================================================== */

    const elapsed = clock.getElapsedTime();

    /* Movimento di camera morbido: ingresso (dolly) + leggero respiro */

    if (!reducedMotion && carModel) {

        let zoom = 1;

        if (introStart !== null) {

            const p = Math.min((elapsed - introStart) / 2.6, 1);

            zoom = 0.62 + 0.38 * (1 - Math.pow(1 - p, 4));

            if (p >= 1) introStart = null;

        } else {

            zoom = 1 + Math.sin(elapsed * 0.5) * 0.02;
        }

        controls.target.y = baseTargetY + Math.sin(elapsed * 0.35) * 0.05;

        /* Onda rossa e lampo di luce alla scomposizione */

        if (burstStart !== null) {

            const b = (elapsed - burstStart) / 1.4;

            if (b < 1) {
                zoom *= 1 + Math.sin(b * Math.PI) * 0.12;
                burstLight.intensity = Math.sin(b * Math.PI) * 60;
                burstLight.position.set(0, 1.2, 0);

                if (stageRing) {
                    const r = stageRing.userData.radius * (0.15 + b * 1.1);
                    stageRing.scale.set(r, r, 1);
                    stageRing.material.opacity = (1 - b) * 0.9;
                }
            } else {
                burstLight.intensity = 0;

                if (stageRing) stageRing.material.opacity = 0;

                burstStart = null;
            }
        }

        if (Math.abs(camera.zoom - zoom) > 0.0001) {
            camera.zoom = zoom;
            camera.updateProjectionMatrix();
        }
    }

    controls.update();

    /* Il motore si spegne se si esce dalla scheda "Motore" */

    if (engineSound.running && !(detailActive && detailId === "engine")) {
        engineSound.stop();
    }

    updateEngineDash();

    if (detailActive && detailPivot) {
        detailPivot.rotation.y += 0.008;

        /* Tempo dell'animazione: col motore acceso scorre in proporzione ai giri */

        const step = Math.min(elapsed - detailLastElapsed, 0.1);
        const speed = engineSound.running && detailId === "engine"
            ? Math.min(Math.max(engineSound.rpmFactor, 0.4), 9)
            : 1;

        detailTime += step * speed;

        if (detailBuilt) {
            try {
                detailBuilt.userData.update(detailTime);
            } catch (error) {
                console.warn("Animazione del componente non riuscita:", error);
                detailBuilt = null;
            }
        }

        detailRenderer.render(detailScene, detailCamera);
    }

    detailLastElapsed = elapsed;


    /* =====================================================
       ANIMAZIONE CAMERA
       ===================================================== */

    if (cameraAnimating) {

        camera.position.lerp(
            cameraTargetPosition,
            0.06
        );

        controls.target.copy(cameraLookTarget);

        /*
           Quando siamo abbastanza vicini
           alla posizione finale, fermiamo
           l'animazione.
        */

        if (
            camera.position.distanceTo(
                cameraTargetPosition
            ) < 0.01
        ) {

            camera.position.copy(
                cameraTargetPosition
            );

            cameraAnimating = false;

        }

    }

    renderer.render(
        scene,
        camera
    );

}


animate();

