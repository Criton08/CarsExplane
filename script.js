import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/* =========================================================
   HERO - SLIDER IMMAGINI
   ========================================================= */

const params = new URLSearchParams(window.location.search);
const carId = params.get("car") || "01";

const vehicles = {
    "01": {
        name: "Alfa Romeo 33 Stradale",
        model: "models/vehicle01.glb",
        heroImage: "img/auto1/01.jpg"
    },

    "02": {
        name: "VEHICLE 02",
        model: "models/vehicle02.glb",
        heroImage: "img/auto2/02.jpg"
    },

    "03": {
        name: "VEHICLE 03",
        model: "models/vehicle03.glb",
        heroImage: "img/auto3/03.jpg"
    },

    "04": {
        name: "VEHICLE 04",
        model: "models/vehicle04.glb",
        heroImage: "img/auto4/04.jpg"
    },

    "05": {
        name: "VEHICLE 05",
        model: "models/vehicle05.glb",
        heroImage: "img/auto5/05.jpg"
    },

    "06": {
        name: "VEHICLE 06",
        model: "models/vehicle06.glb",
        heroImage: "img/auto6/06.jpg"
    }
};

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
        icon: "⚙️"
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
        icon: "🔩"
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
        icon: "🛞"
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
        icon: "🛑"
    },

    steering: {
        number: "05",
        category: "CONTROLLO",
        title: "Sterzo",
        description:
            "Il sistema di sterzo permette al conducente di modificare la direzione della vettura.",
        function:
            "Trasmette il movimento del volante alle ruote anteriori.",
        parts: [
            "Volante",
            "Colonna sterzo",
            "Scatola guida",
            "Tiranti",
            "Mozzi"
        ],
        icon: "🎯"
    },

    electrical: {
        number: "06",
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
        icon: "⚡"
    },

    wheels: {
        number: "07",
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
        icon: "⭕"
    },

    body: {
        number: "08",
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
        icon: "🚗"
    }
};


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

    Object.entries(components).forEach(([id, component]) => {

        const card = document.createElement("article");

        card.className = "component-card";

        card.innerHTML = `
            <div class="component-card-number">
                ${component.number}
            </div>

            <div class="component-card-icon">
                ${component.icon}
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

renderer.shadowMap.enabled = true;

renderer.shadowMap.type = THREE.PCFSoftShadowMap;

threeContainer.appendChild(renderer.domElement);


/* =========================================================
   LUCI
   ========================================================= */

const ambientLight = new THREE.AmbientLight(
    0xffffff,
    2
);

scene.add(ambientLight);


const hemisphereLight = new THREE.HemisphereLight(
    0xffffff,
    0x222222,
    2
);

scene.add(hemisphereLight);


const mainLight = new THREE.DirectionalLight(
    0xffffff,
    4
);

mainLight.position.set(
    5,
    8,
    6
);

mainLight.castShadow = true;

scene.add(mainLight);


const fillLight = new THREE.DirectionalLight(
    0xffffff,
    2
);

fillLight.position.set(
    -5,
    2,
    -5
);

scene.add(fillLight);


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

/* =========================================================
   CREA PULSANTE SCOMPONI
   ========================================================= */

const decomposeButton = document.createElement("button");

decomposeButton.id = "decomposeButton";

decomposeButton.textContent = "SCOMPONI MACCHINA";

decomposeButton.style.position = "absolute";
decomposeButton.style.left = "50%";
decomposeButton.style.bottom = "30px";
decomposeButton.style.transform = "translateX(-50%)";

decomposeButton.style.padding = "16px 32px";

decomposeButton.style.background = "#ff3b30";
decomposeButton.style.color = "#ffffff";

decomposeButton.style.border = "none";

decomposeButton.style.borderRadius = "4px";

decomposeButton.style.fontWeight = "700";

decomposeButton.style.fontSize = "14px";

decomposeButton.style.letterSpacing = "1px";

decomposeButton.style.cursor = "pointer";

decomposeButton.style.zIndex = "20";

decomposeButton.style.transition =
    "transform 0.2s ease, background 0.2s ease";

decomposeButton.style.boxShadow =
    "0 10px 30px rgba(255,59,48,0.25)";

threeContainer.style.position = "relative";

threeContainer.appendChild(decomposeButton);


/* =========================================================
   CARICAMENTO GLB
   ========================================================= */

const loader = new GLTFLoader();

loader.load(

    vehicles[carId].model,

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

        carModel.traverse((object) => {

            if (object.isMesh) {

                object.castShadow = true;

                object.receiveShadow = true;

                if (object.material) {

                    object.material.needsUpdate = true;

                }

            }

        });


        scene.add(carModel);


        /* ---------------------------------------------
           CAMERA
           --------------------------------------------- */

        fitCameraToCar();


        /* ---------------------------------------------
           NASCONDI LOADING
           --------------------------------------------- */

        if (loading) {
            loading.style.display = "none";
        }

        if (modelHint) {
            modelHint.textContent =
                "La vettura ruota automaticamente";
        }


        /* ---------------------------------------------
           MOSTRA PULSANTE
           --------------------------------------------- */

        decomposeButton.style.display = "block";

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

            loading.textContent =
                `CARICAMENTO ${percentage}%`;
        }

    },

    (error) => {

        console.error(
            "Errore caricamento modello:",
            error
        );

        if (loading) {

            loading.textContent =
                "ERRORE NEL CARICAMENTO DEL MODELLO";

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


    camera.lookAt(center);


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

            }, 100);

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
        icon.textContent =
            component.icon;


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

                parts.appendChild(li);

            }
        );

    }


    /*
       EVIDENZIA EVENTUALI PARTI DEL MODELLO
    */

    highlightModelPart(id);


    /*
       MOSTRA DETAIL
    */

    if (componentDetail) {

        componentDetail.style.display =
            "block";

        setTimeout(() => {

            componentDetail.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

        }, 100);

    }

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


    /* =====================================================
       CERCA SOLO LE RUOTE
       ===================================================== */

    if (componentId !== "wheels") {
        return;
    }

    const wheelKeywords = [
        "wheel",
        "tire",
        "tyre",
        "ruota",
        "pneumatic"
    ];

    let wheelsFound = 0;


    carModel.traverse((object) => {

        if (!object.isMesh || !object.material) {
            return;
        }

        const objectName =
            (object.name || "").toLowerCase();

        const isWheel =
            wheelKeywords.some(term =>
                objectName.includes(term)
            );

        if (!isWheel) {
            return;
        }


        /* =================================================
           SALVA MATERIALE ORIGINALE
           ================================================= */

        object.userData.originalMaterial =
            object.material;


        /* =================================================
           CREA COPIA DEL MATERIALE
           ================================================= */

        object.material =
            object.material.clone();


        /* =================================================
           ROSSO
           ================================================= */

        if (object.material.emissive) {

            object.material.emissive =
                new THREE.Color(0xff0000);

            object.material.emissiveIntensity = 1.5;

        }


        wheelsFound++;

    });


    console.log(
        "Ruote evidenziate:",
        wheelsFound
    );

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

            selectedObject = null;

            cameraAnimating = false;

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
                "block";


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

    }
);


/* =========================================================
   ANIMAZIONE
   ========================================================= */

function animate() {

    requestAnimationFrame(animate);

    /* =====================================================
       ROTAZIONE AUTOMATICA
       ===================================================== */

    if (
        carModel &&
        modelRotationEnabled
    ) {

        carModel.rotation.y += 0.003;

    }

    /* =====================================================
       ANIMAZIONE CAMERA
       ===================================================== */

    if (cameraAnimating) {

        camera.position.lerp(
            cameraTargetPosition,
            0.06
        );

        camera.lookAt(
            cameraLookTarget
        );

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

