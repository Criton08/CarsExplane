# CarsExplane (sito "Novantra", azienda inventata)

Sito web statico e interattivo che mostra l'anatomia di un'auto: modello 3D esplorabile, schede dei componenti (motore, ecc.) con descrizione, funzione e parti. Contenuti e UI in **italiano**.

## Stack e versioni

- HTML5 + CSS3 + JavaScript vanilla (ES modules). **Nessun build step, nessun package manager, nessun framework.**
- **Three.js 0.180.0**, caricato da CDN (jsDelivr) tramite `importmap` in `vehicle.html`:
  - `three` → `https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js`
  - `three/addons/` → `https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/`
  - Usato: `GLTFLoader` per i modelli `.glb`.
- Serve la connessione internet (CDN) per far funzionare il 3D.
- Ambiente di sviluppo: Windows 11, PowerShell/Git Bash. Il progetto non è (ancora) un repository git.

## Struttura cartelle

```
CarsExplane/
├── index.html        # Home: griglia di 6 veicoli (link a vehicle.html?car=NN). Usa home.css
├── vehicle.html      # Pagina veicolo: hero, intro, viewer 3D, griglia componenti, dettaglio. Usa style.css
├── script.js         # Logica di vehicle.html (ES module): slider hero, viewer Three.js, schede componenti
├── engineSound.js    # Suono motore (Web Audio) + simulazione giri/velocità/marce (build.vmax, gears, trans): tasto W o pulsante "Gas" sulla scheda "Motore", con contagiri e tachimetro (#engineDash). Usa sounds/auto<N>/ se presenti, altrimenti sintesi
├── sounds/auto1/ … auto6/   # sounds.json (più loop per giri, gas on/off) oppure idle.mp3 + rev/start/stop.mp3 opzionali
├── home.css          # Stili solo per index.html
├── style.css         # Stili solo per vehicle.html
├── data/
│   └── vehicles.js   # Dati veicoli (vehicles, vehicleData) — NON ancora importato da nessuna pagina
├── models/           # vehicle01.glb … vehicle06.glb
└── img/
    ├── logo/logo.svg   # logo Novantra (logo.png = vecchio logo, non più usato)
    └── auto1/ … auto6/   # 01.jpg … 06.jpg per ogni auto (usate dallo slider hero)
```

Il parametro `?car=NN` (default `01`) seleziona il veicolo: `script.js` ricava la cartella immagini (`img/auto<N>/`) e il modello (`models/vehicleNN.glb`).

## Come si avvia

Non c'è nulla da installare. Gli ES module e il caricamento dei `.glb` **non funzionano aprendo i file con `file://`**: serve un server HTTP locale dalla root del progetto, ad esempio:

```powershell
python -m http.server 8000
# oppure
npx serve .
```

Poi aprire `http://localhost:8000/index.html` (o direttamente `http://localhost:8000/vehicle.html?car=01`).

Non esistono test, linter o script di build.

## Convenzioni

- **ID veicolo**: stringa a due cifre (`"01"`…`"06"`). Cartella immagini `auto<N>` (senza zero iniziale), modello `vehicle<NN>.glb` (con zero).
- **Nomi**: variabili/funzioni JS in `camelCase`; classi CSS e id HTML in `kebab-case`/`camelCase` come già presenti (`hero-image`, `componentGrid`) — seguire lo stile del file che si modifica.
- **Indentazione**: 4 spazi, virgolette doppie in JS, punto e virgola a fine istruzione.
- **Commenti**: blocchi a banner `/* ===== SEZIONE ===== */` in JS e `<!-- ===== SEZIONE ===== -->` in HTML; commenti in italiano.
- **Componenti**: definiti come oggetti in `script.js` (`components`) con `number`, `category`, `title`, `description`, `function`, `parts[]`, `icon`. Le schede in `#componentGrid` sono generate da JS, non scritte a mano nell'HTML.
- **Highlight 3D**: i materiali originali delle mesh vengono salvati in `object.userData.originalMaterial` e ripristinati al reset — mantenere questo meccanismo.
- Testi UI in italiano; tag `<html lang="it">`.

## Cosa NON fare

- **Non** aggiungere bundler, npm, TypeScript o framework (React, Vue, ecc.) senza richiesta esplicita.
- **Non** cambiare la versione di Three.js in un solo posto: se serve, aggiornare entrambe le righe dell'`importmap`, verificando la compatibilità con `GLTFLoader`.
- **Non** rinominare/spostare `models/`, `img/autoN/` o i file `.glb`/`.jpg` (numerazione fissa `01`–`06`): i percorsi sono costruiti dinamicamente in `script.js`.
- **Non** mischiare gli stili: `home.css` è solo per la home, `style.css` solo per `vehicle.html`.
- **Non** riscrivere a mano le schede componenti nell'HTML: vengono generate da `script.js`.
- **Non** duplicare altri dati veicolo: `vehicles` esiste già sia in `script.js` che in `data/vehicles.js` (duplicazione nota). Quando si modificano i dati, tenere allineati i due file oppure unificarli (importando `data/vehicles.js` come module) solo se richiesto.
- **Non** committare asset pesanti o sostituire i `.glb` senza verificare dimensione e che i nomi delle mesh corrispondano a quelli usati in `script.js`.
- **Non** aprire le pagine con `file://` per testare: usare sempre il server locale.

## Stato noto / da sistemare

- In `vehicle.html` gli `src` iniziali delle immagini hero (`img/01.jpg`, `img/02.jpg`) non esistono: vengono sovrascritti da `script.js` all'avvio.
- Solo il veicolo `01` (Alfa Romeo 33 Stradale) ha nome e dati reali; `02`–`06` sono segnaposto (`VEHICLE 0N`).
- `data/vehicles.js` contiene `vehicleData` dettagliato per l'auto `01` ma non è collegato alle pagine.
