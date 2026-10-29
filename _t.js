window.__errs = [];
window.addEventListener("error", (e) => window.__errs.push(e.message + " @" + (e.filename || "").split("/").pop() + ":" + e.lineno));
window.addEventListener("unhandledrejection", (e) => window.__errs.push("rej " + ((e.reason && e.reason.message) || e.reason)));

(async () => {
    const sleep = (t) => new Promise((r) => setTimeout(r, t));
    const d = document.createElement("pre");
    d.id = "RES";
    document.body.prepend(d);
    const log = (m) => { d.textContent += m + " | "; };

    try {
        for (let i = 0; i < 600; i++) {
            const b = document.getElementById("decomposeButton");
            if (b && b.style.display === "inline-flex") break;
            await sleep(100);
        }

        const b = document.getElementById("decomposeButton");
        log("btn:" + (b && b.style.display));
        if (b) b.click();
        await sleep(1500);

        const cards = [...document.querySelectorAll(".component-card")];
        log("cards:" + cards.length);

        for (const c of cards) {
            c.click();
            await sleep(1200);
            const v = document.getElementById("detailViewer");
            const cv = v && v.querySelector("canvas");
            log(c.querySelector("h3").textContent.trim() + ": viewer=" + (v && v.style.display) + " canvas=" + (cv ? cv.width + "x" + cv.height : "none"));
        }
    } catch (e) {
        log("EXC " + e.message + " " + e.stack);
    }

    log("ERRS:" + JSON.stringify(window.__errs));
})();
