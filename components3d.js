import { buildWheel } from "./components/wheel.js";
import { buildEngine } from "./components/engine.js";
import { buildTransmission } from "./components/transmission.js";
import { buildSuspension } from "./components/suspension.js";
import { buildBrakes } from "./components/brakes.js";
import { buildElectrical } from "./components/electrical.js";

export { buildWheel };

/* =========================================================
   FUNZIONE PUBBLICA
   Ogni modulo in components/ costruisce un THREE.Group
   a partire dai parametri dell'auto (vehicles[id].build).
   ========================================================= */

export function buildComponent(id, params) {

    const p = params || {};

    switch (id) {
        case "engine":       return buildEngine(p);
        case "transmission": return buildTransmission(p);
        case "suspension":   return buildSuspension(p);
        case "brakes":       return buildBrakes(p);
        case "electrical":   return buildElectrical(p);
        case "wheels":       return buildWheel(p, 1.5);
        default:             return null;
    }
}
