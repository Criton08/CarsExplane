/* =========================================================
   EFFETTI CONDIVISI (home + pagina veicolo)
   ========================================================= */

(function () {
    "use strict";

    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var doc = document.documentElement;


    /* ===== STILI CONDIVISI (iniettati) ===== */

    var sharedCss = [
        ".fx-grain{position:fixed;inset:0;z-index:1500;pointer-events:none;opacity:.055;",
        "background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\");}",

        ".fx-cursor{position:fixed;left:0;top:0;width:460px;height:460px;margin:-230px 0 0 -230px;border-radius:50%;",
        "background:radial-gradient(circle,rgba(255,59,48,.14),rgba(255,59,48,.04) 45%,transparent 68%);",
        "mix-blend-mode:screen;pointer-events:none;z-index:1;opacity:0;transition:opacity .5s ease;will-change:transform;}",
        ".fx-cursor.is-on{opacity:1;}",

        ".fx-curtain{position:fixed;inset:0;z-index:3000;background:#07090d;pointer-events:none;",
        "transform:translateY(100%);transition:transform .42s cubic-bezier(.76,0,.24,1);}",
        ".fx-curtain::before{content:'';position:absolute;left:0;top:0;width:100%;height:2px;",
        "background:linear-gradient(90deg,transparent,#ff3b30,transparent);}",
        ".is-leaving .fx-curtain{transform:none;}",
        "body{animation:fx-page-in .7s cubic-bezier(.22,1,.36,1) both;}",
        "@keyframes fx-page-in{from{opacity:0}to{opacity:1}}",

        ".fx-rail{position:fixed;left:22px;top:50%;z-index:900;display:none;flex-direction:column;align-items:center;gap:0;",
        "transform:translateY(-50%);font:600 10px/1 'JetBrains Mono',Consolas,monospace;letter-spacing:.2em;}",
        ".fx-rail a{display:block;padding:10px 6px;color:#8b93a1;transition:color .3s;}",
        ".fx-rail a:hover,.fx-rail a.is-active{color:#ff5147;}",
        ".fx-rail-line{position:relative;width:1px;height:46px;background:rgba(255,255,255,.12);overflow:hidden;}",
        ".fx-rail-line i{position:absolute;left:0;top:0;width:100%;height:100%;background:#ff3b30;transform-origin:0 0;transform:scaleY(0);}",
        "@media (min-width:1280px){.fx-rail{display:flex;}}",

        "@media (prefers-reduced-motion:reduce){body{animation:none}.fx-curtain{display:none}.fx-cursor{display:none}}"
    ].join("");

    var styleTag = document.createElement("style");
    styleTag.textContent = sharedCss;
    document.head.appendChild(styleTag);


    /* ===== GRANA + LUCE CHE SEGUE IL CURSORE ===== */

    var grain = document.createElement("div");
    grain.className = "fx-grain";
    grain.setAttribute("aria-hidden", "true");
    document.body.appendChild(grain);

    var cursor = null;

    if (finePointer && !reduced) {
        cursor = document.createElement("div");
        cursor.className = "fx-cursor";
        cursor.setAttribute("aria-hidden", "true");
        document.body.appendChild(cursor);
    }


    /* ===== TRANSIZIONE DI PAGINA ===== */

    var curtain = document.createElement("div");
    curtain.className = "fx-curtain";
    curtain.setAttribute("aria-hidden", "true");
    document.body.appendChild(curtain);

    document.addEventListener("click", function (event) {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        var link = event.target.closest && event.target.closest("a[href]");
        if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
        if (link.origin !== window.location.origin) return;

        var samePage = link.pathname === window.location.pathname && link.search === window.location.search;
        if (samePage) return;

        if (reduced) return;

        event.preventDefault();
        document.body.classList.add("is-leaving");

        window.setTimeout(function () {
            window.location.href = link.href;
        }, 420);
    });

    window.addEventListener("pageshow", function (event) {
        if (event.persisted) document.body.classList.remove("is-leaving");
    });


    /* ===== BARRA DI AVANZAMENTO + HEADER ===== */

    var bar = document.createElement("div");
    bar.className = "fx-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);

    var header = document.querySelector(".header");
    var railFill = null;
    var scrollTicking = false;

    function onScroll() {
        if (scrollTicking) return;
        scrollTicking = true;

        requestAnimationFrame(function () {
            var max = doc.scrollHeight - window.innerHeight;
            var ratio = max > 0 ? window.scrollY / max : 0;
            ratio = Math.min(ratio, 1);

            bar.style.transform = "scaleX(" + ratio + ")";
            if (railFill) railFill.style.transform = "scaleY(" + ratio + ")";

            if (header) header.classList.toggle("is-scrolled", window.scrollY > 40);

            scrollTicking = false;
        });

        wake();
    }

    window.addEventListener("scroll", onScroll, { passive: true });


    /* ===== PARALLASSE HERO + CURSORE (un solo loop, attivo solo se serve) ===== */

    var hero = document.querySelector(".hero");
    var parallaxBg = document.querySelector(".hero-background, .hero-images");
    var parallaxGrid = document.querySelector(".hero-grid");

    var pointer = { x: 0, y: 0, tx: 0, ty: 0, cx: 0, cy: 0, tcx: 0, tcy: 0 };
    var heroVisible = true;
    var looping = false;

    function frame() {
        pointer.x += (pointer.tx - pointer.x) * 0.06;
        pointer.y += (pointer.ty - pointer.y) * 0.06;
        pointer.cx += (pointer.tcx - pointer.cx) * 0.14;
        pointer.cy += (pointer.tcy - pointer.cy) * 0.14;

        if (cursor) {
            cursor.style.transform = "translate3d(" + pointer.cx.toFixed(1) + "px," + pointer.cy.toFixed(1) + "px,0)";
        }

        if (hero && heroVisible && !reduced) {
            var sy = Math.min(window.scrollY, window.innerHeight * 1.2);

            if (parallaxBg) {
                parallaxBg.style.transform =
                    "translate3d(" + (pointer.x * -24).toFixed(2) + "px," + (pointer.y * -16 + sy * 0.18).toFixed(2) + "px,0) scale(1.07)";
            }

            if (parallaxGrid) {
                parallaxGrid.style.transform =
                    "translate3d(" + (pointer.x * 14).toFixed(2) + "px," + (pointer.y * 9).toFixed(2) + "px,0)";
            }
        }

        var settled =
            Math.abs(pointer.tx - pointer.x) < 0.002 &&
            Math.abs(pointer.ty - pointer.y) < 0.002 &&
            Math.abs(pointer.tcx - pointer.cx) < 0.3 &&
            Math.abs(pointer.tcy - pointer.cy) < 0.3;

        if (settled) {
            looping = false;
            return;
        }

        requestAnimationFrame(frame);
    }

    function wake() {
        if (looping || reduced) return;
        looping = true;
        requestAnimationFrame(frame);
    }

    if (!reduced) {
        window.addEventListener("pointermove", function (event) {
            pointer.tx = (event.clientX / window.innerWidth - 0.5) * 2;
            pointer.ty = (event.clientY / window.innerHeight - 0.5) * 2;

            if (cursor) {
                if (!cursor.classList.contains("is-on")) {
                    pointer.cx = pointer.tcx = event.clientX;
                    pointer.cy = pointer.tcy = event.clientY;
                    cursor.classList.add("is-on");
                }
                pointer.tcx = event.clientX;
                pointer.tcy = event.clientY;
            }

            wake();
        }, { passive: true });

        document.addEventListener("pointerleave", function () {
            if (cursor) cursor.classList.remove("is-on");
        });

        if (hero && "IntersectionObserver" in window) {
            new IntersectionObserver(function (entries) {
                heroVisible = entries[0].isIntersecting;
            }).observe(hero);
        }

        wake();
    }


    /* ===== CONTATORI ANIMATI ===== */

    function countUp(el) {
        if (el.getAttribute("data-counted")) return;
        el.setAttribute("data-counted", "1");

        var original = el.textContent;
        var match = original.match(/\d+/);

        if (!match || reduced) return;

        var target = parseInt(match[0], 10);
        var width = match[0].length;
        var start = performance.now();
        var duration = target > 100 ? 1600 : 1100;

        function step(now) {
            var p = Math.min((now - start) / duration, 1);
            var eased = 1 - Math.pow(1 - p, 4);
            var value = String(Math.round(target * eased));

            while (value.length < width) value = "0" + value;

            el.textContent = original.replace(match[0], value);

            if (p < 1) requestAnimationFrame(step);
        }

        requestAnimationFrame(step);
    }

    function startCounters(selector, delay) {
        var nodes = document.querySelectorAll(selector);

        window.setTimeout(function () {
            nodes.forEach(countUp);
        }, delay);
    }

    /* Home: i contatori partono subito, quelli della pagina veicolo dopo il caricamento dei dati */

    startCounters("[data-count]", 900);
    window.addEventListener("va:ready", function () {
        startCounters("[data-count-late]", 700);
    });


    /* ===== COMPARSA ALLO SCROLL (pagina veicolo) ===== */

    if (!document.querySelector(".reveal") && "IntersectionObserver" in window && !reduced) {
        var targets = document.querySelectorAll(
            ".intro-content, .section-label, .model-wrapper, .vehicle-pager a, .components-header"
        );

        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add("fx-in");
                    io.unobserve(entry.target);
                }
            });
        }, { threshold: 0.15 });

        targets.forEach(function (el) {
            el.classList.add("fx-reveal");
            io.observe(el);
        });
    }


    /* ===== LUCE E TILT 3D SULLE CARD ===== */

    if (!reduced) {
        var cardSelector = ".vehicle-card, .component-card";
        var tiltPending = null;
        var tiltQueued = false;

        document.addEventListener("pointermove", function (event) {
            var card = event.target.closest && event.target.closest(cardSelector);
            if (!card) return;

            var rect = card.getBoundingClientRect();
            var x = event.clientX - rect.left;
            var y = event.clientY - rect.top;
            var max = card.classList.contains("vehicle-card") ? 5 : 4;

            tiltPending = { card: card, x: x, y: y, rect: rect, max: max };

            if (tiltQueued) return;
            tiltQueued = true;

            requestAnimationFrame(function () {
                var t = tiltPending;
                tiltQueued = false;
                if (!t) return;

                t.card.style.setProperty("--mx", t.x + "px");
                t.card.style.setProperty("--my", t.y + "px");

                if (finePointer) {
                    t.card.style.setProperty("--ry", ((t.x / t.rect.width - 0.5) * 2 * t.max).toFixed(2) + "deg");
                    t.card.style.setProperty("--rx", ((0.5 - t.y / t.rect.height) * 2 * t.max).toFixed(2) + "deg");
                }
            });
        });

        document.addEventListener("pointerout", function (event) {
            var card = event.target.closest && event.target.closest(cardSelector);
            if (!card || card.contains(event.relatedTarget)) return;

            card.style.setProperty("--rx", "0deg");
            card.style.setProperty("--ry", "0deg");
        });
    }


    /* ===== BINARIO SEZIONI (solo home) ===== */

    var railSections = [
        { id: "main", label: "00" },
        { id: "how", label: "01" },
        { id: "vehicles", label: "02" }
    ];

    var heroEl = document.querySelector(".hero");

    if (heroEl && document.getElementById("how") && document.getElementById("vehicles")) {
        var rail = document.createElement("nav");
        rail.className = "fx-rail";
        rail.setAttribute("aria-label", "Sezioni della pagina");

        railSections.forEach(function (s, index) {
            var a = document.createElement("a");
            a.href = "#" + s.id;
            a.textContent = s.label;
            a.setAttribute("data-rail", s.id);
            rail.appendChild(a);

            if (index === 0) {
                var line = document.createElement("div");
                line.className = "fx-rail-line";
                line.setAttribute("aria-hidden", "true");
                railFill = document.createElement("i");
                line.appendChild(railFill);
                rail.appendChild(line);
            }
        });

        document.body.appendChild(rail);

        if ("IntersectionObserver" in window) {
            var railLinks = rail.querySelectorAll("a");
            var spy = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;

                    var id = entry.target === heroEl ? "main" : entry.target.id;

                    railLinks.forEach(function (l) {
                        l.classList.toggle("is-active", l.getAttribute("data-rail") === id);
                    });
                });
            }, { rootMargin: "-45% 0px -50% 0px" });

            spy.observe(heroEl);
            spy.observe(document.getElementById("how"));
            spy.observe(document.getElementById("vehicles"));
        }
    }

    onScroll();
})();
