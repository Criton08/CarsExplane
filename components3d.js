import { buildWheel } from "./components/wheel.js";
import { buildEngine } from "./components/engine.js";
import { buildTransmission } from "./components/transmission.js";
import { buildSuspension } from "./components/suspension.js";
import { buildBrakes } from "./components/brakes.js";
import { buildElectrical } from "./components/electrical.js";
import { applyRealism } from "./components/realism.js";

export { buildWheel };

/* =========================================================
   FUNZIONE PUBBLICA
   Ogni modulo in components/ costruisce un THREE.Group
   a partire dai parametri dell'auto (vehicles[id].build).
   ========================================================= */

export function buildComponent(id, params) {

    const p = params || {};

    let built = null;

    switch (id) {
        case "engine":       built = buildEngine(p); break;
        case "transmission": built = buildTransmission(p); break;
        case "suspension":   built = buildSuspension(p); break;
        case "brakes":       built = buildBrakes(p); break;
        case "electrical":   built = buildElectrical(p); break;
        case "wheels":       built = buildWheel(p, 1.5); break;
        default:             return null;
    }

    /* Materiali fisici, micro-superficie e ombre */

    return applyRealism(built);
}
