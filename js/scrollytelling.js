/* =========================================================
   SCROLLYTELLING
   1. Strassen-SVG direkt ins HTML laden (damit CSS sie zeichnen kann)
   2. Beobachten, welche Textkarte in der Bildschirmmitte ist
   3. Die Schritt-Nummer setzen – den Rest macht das CSS
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
    const story = document.querySelector(".story");
    if (!story) return;

    /* ---------- 1. Strassen laden ----------
       Ein <img> kann CSS nicht verändern. Darum holen wir den
       SVG-Code und setzen ihn direkt in den Container. */
    const roads = story.querySelector(".roads");
    fetch("img/karte/strasse.svg")
        .then((antwort) => antwort.text())
        .then((svg) => {
            roads.innerHTML = svg;
        })
        .catch(() => {
            // Falls das Laden nicht klappt: normales Bild, ohne Zeichen-Effekt
            roads.innerHTML = '<img src="img/karte/strasse.svg" alt="">';
        });

    /* ---------- Zoom-Bilder laden ----------
       Handy bekommt die kleinere Version (spart Speicher). */
    const klein = window.innerWidth <= 900;
    story.querySelectorAll(".zoom-bild img").forEach((bild) => {
        bild.src = klein ? bild.dataset.klein : bild.dataset.gross;
    });

    /* ---------- 2. Schritt anzeigen ---------- */
    function zeigeSchritt(schritt) {
        story.dataset.step = schritt;   // fürs CSS (z.B. Herauszoomen bei 7)

        // Alles mit data-from: ab diesem Schritt sichtbar
        story.querySelectorAll("[data-from]").forEach((el) => {
            const ab = Number(el.dataset.from);
            el.classList.toggle("is-on", schritt >= ab);      // schon da
            el.classList.toggle("is-active", schritt === ab); // genau jetzt
        });

        // Die aktuelle Textkarte hervorheben
        story.querySelectorAll(".story-step").forEach((step) => {
            step.classList.toggle("is-active", Number(step.dataset.step) === schritt);
        });
    }

    /* ---------- 3. Beobachter ----------
       rootMargin -50% oben und unten = nur eine dünne Linie
       in der Bildschirmmitte zählt. Kreuzt eine Karte diese
       Linie, wird ihr Schritt aktiv. */
    const beobachter = new IntersectionObserver((eintraege) => {
        eintraege.forEach((eintrag) => {
            if (eintrag.isIntersecting) {
                zeigeSchritt(Number(eintrag.target.dataset.step));
            }
        });
    }, { rootMargin: "-50% 0px -50% 0px" });

    story.querySelectorAll(".story-step").forEach((step) => beobachter.observe(step));

    zeigeSchritt(1);

    /* ---------- 4. Einmal messen statt bei jedem Bild ----------
       Positionen abfragen (getBoundingClientRect, offsetHeight) zwingt den
       Browser, das Layout neu zu berechnen. Passiert das beim Scrollen
       zwanzigmal pro Bild, ruckelt es. Darum messen wir nur beim Laden und
       wenn sich die Grösse ändert, und rechnen beim Scrollen nur noch mit
       scrollY. Das ist reine Mathematik und kostet fast nichts. */
    const karte = story.querySelector(".story-map");
    const zoomElemente = story.querySelectorAll("[data-zoom]");
    const legende = story.querySelector(".story-legend");
    const punkte = story.querySelectorAll(".story-legend li");
    const karten = story.querySelectorAll(".story-step");
    const texte = story.querySelectorAll(".story-card");
    const roads2 = roads;
    const haeuser = story.querySelectorAll(".gebaeude .haus");
    const handyAbfrage = window.matchMedia("(max-width: 600px), (max-width: 900px) and (orientation: portrait)");

    let masse;   // hier steht alles Gemessene drin

    /* Zeichenfläche fürs Herauszoomen.
       Statt die riesige Karte (am Laptop 5x Bildschirmbreite) zu verkleinern,
       malen wir in jedem Bild nur den sichtbaren Ausschnitt auf eine Fläche,
       die genau so gross ist wie der Bildschirm. Das ist immer gleich wenig
       Arbeit, egal wie stark gezoomt ist. */
    const buehne = story.querySelector(".story-graphic");
    const flaeche = document.createElement("canvas");
    flaeche.className = "zoom-flaeche";
    flaeche.setAttribute("aria-hidden", "true");
    buehne.insertBefore(flaeche, karte);   // direkt vor die Karte
    const stift = flaeche.getContext("2d");
    const bildOhne = story.querySelector(".zoom-ohne");
    const bildMit = story.querySelector(".zoom-mit");
    let pixel = 1;
    let letzteZeichnung = "";

    function messen() {
        const y = window.scrollY;
        const oben = (el) => el.getBoundingClientRect().top + y;   // Position auf der ganzen Seite
        masse = {
            hoehe: window.innerHeight,
            story: oben(story),
            schritte: [...karten].map((k) => ({ top: oben(k), h: k.offsetHeight })),
            texte: [...texte].map((t) => oben(t)),
            grenze: legende.offsetTop + legende.offsetHeight + 16,
            ansicht: ansicht(),
            // für die Zeichenfläche: Grösse der Bühne und der "normalen" Karte
            buehneB: buehne.clientWidth,
            buehneH: buehne.clientHeight
        };
        masse.kartenB = karte.offsetWidth / masse.ansicht.basis;   // Breite bei Zoom 1

        // Zeichenfläche so gross wie die Bühne, in echten Bildschirm-Pixeln (scharf auf Retina)
        pixel = Math.min(window.devicePixelRatio || 1, 2);
        flaeche.width = Math.round(masse.buehneB * pixel);
        flaeche.height = Math.round(masse.buehneH * pixel);
        letzteZeichnung = "";   // nach Grössenänderung neu zeichnen
    }

    /* ---------- 5. Herauszoomen mit dem Scrollen ----------
       Zwischen Schritt 5 (Gebäude) und Schritt 7 (ganze Insel)
       rechnen wir aus, wie weit man gescrollt hat: 0 = Anfang, 1 = Ende. */

    // Start- und Endansicht. x/y = Position auf der Karte (0–1), zoom = Vergrösserung.
    function ansicht() {
        const handy = handyAbfrage.matches;   // gleiche Bedingung wie die Media Query im CSS
        // Handy: die Küste (y ≈ 0.12) soll bei etwa 30 % der Bildschirmhöhe stehen
        const hoehe = karte.offsetHeight / (handy ? 3 : 5);
        const handyY = 0.12 + 0.2 * window.innerHeight / (5 * hoehe);
        return {
            handy,
            basis: handy ? 3 : 5,   // so gross ist die Karte im CSS gebaut (Handy 3x, Laptop 5x)
            start: { zoom: 5, x: 0.494, y: handy ? handyY : 0.165 },
            ende:  handy ? { zoom: 1.35, x: 0.519, y: 0.47 }
                         : { zoom: 1,    x: 0.5,   y: 0.5  }
        };
    }

    // Wo sollte der Zoom gerade sein? (0 bis 1)
    function zoomZiel(y) {
        const mitte = masse.hoehe / 2;
        const a = masse.schritte[4];   // Karte 5
        const b = masse.schritte[6];   // Karte 7
        const anfang = a.top - y + a.h * 0.8;   // kurz nach Karte 5
        const ende = b.top - y + b.h / 2;       // Mitte von Karte 7
        return Math.min(1, Math.max(0, (mitte - anfang) / (ende - anfang)));
    }

    let letzterTransform = "";
    function zoomAnwenden(p) {
        const { basis, start: s0, ende: s1 } = masse.ansicht;

        // Zoom gleichmässig vom Start- zum Endwert (mit Potenz)
        const zoom = s0.zoom * Math.pow(s1.zoom / s0.zoom, p);

        // Mittelpunkt so wählen, dass um einen festen Punkt herausgezoomt wird
        const anteil = (1 / s1.zoom - 1 / zoom) / (1 / s1.zoom - 1 / s0.zoom); // 1 = Start, 0 = Ende
        const x = s1.x + (s0.x - s1.x) * anteil;
        const y = s1.y + (s0.y - s1.y) * anteil;

        story.classList.toggle("is-zooming", p > 0);   // Karte aus, Zeichenfläche an

        if (p > 0) {
            zeichnen(zoom, x, y, p);
        } else {
            // Noch nicht am Zoomen: die echte Karte in der Startansicht
            const neu = `scale(${(zoom / basis).toFixed(4)}) translate(${((0.5 - x) * 100).toFixed(3)}%, ${((0.5 - y) * 100).toFixed(3)}%)`;
            if (neu !== letzterTransform) {
                karte.style.transform = neu;
                letzterTransform = neu;
            }
        }

        // Legende: Relief-Punkt ab 0.3, orange während dem Zoom
        zoomElemente.forEach((el) => {
            const ab = Number(el.dataset.zoom);
            el.classList.toggle("is-on", p >= ab);
            el.classList.toggle("is-active", p >= ab && p < 1);
        });
    }

    // Malt die Karte so auf die Fläche, wie sie mit diesem Zoom aussehen würde.
    // x/y = welcher Punkt der Karte (0–1) in der Bildschirmmitte steht.
    function zeichnen(zoom, x, y, p) {
        const breite = masse.kartenB * zoom;              // so breit wäre die Karte jetzt
        const hoehe = breite * 2480 / 3507;              // Seitenverhältnis der Karte
        const links = masse.buehneB / 2 - breite * x;    // Punkt x kommt in die Mitte
        const oben = masse.buehneH / 2 - hoehe * y;

        // Relief blendet zwischen 0.3 und 0.4 ein (mit dem Scrollen)
        const relief = Math.min(1, Math.max(0, (p - 0.3) / 0.1));

        // Gleiches Bild wie letztes Mal? Dann nichts tun.
        const schluessel = `${links.toFixed(2)}|${oben.toFixed(2)}|${breite.toFixed(2)}|${relief.toFixed(3)}`;
        if (schluessel === letzteZeichnung) return;
        letzteZeichnung = schluessel;

        stift.setTransform(pixel, 0, 0, pixel, 0, 0);   // in CSS-Pixeln rechnen
        stift.clearRect(0, 0, masse.buehneB, masse.buehneH);
        stift.imageSmoothingQuality = "medium";

        if (relief < 1 && bildOhne.complete) {
            stift.globalAlpha = 1;
            stift.drawImage(bildOhne, links, oben, breite, hoehe);
        }
        if (relief > 0 && bildMit.complete) {
            stift.globalAlpha = relief;
            stift.drawImage(bildMit, links, oben, breite, hoehe);
        }
        stift.globalAlpha = 1;
    }

    /* ---------- 6. Legende: Linie füllt sich ---------- */
    function legendeFuellen(y) {
        const mitte = masse.hoehe / 2;
        // Schritte 1–5: oberer Rand der Karte. Relief und Ganze Insel: Mitte der Karte.
        const mitten = masse.schritte.map((k, i) => (i < 5 ? k.top : k.top + k.h / 2) - y);

        let stand = 0;
        for (let i = 0; i < mitten.length - 1; i++) {
            if (mitte >= mitten[i + 1]) {
                stand = i + 1;
            } else if (mitte > mitten[i]) {
                stand = i + (mitte - mitten[i]) / (mitten[i + 1] - mitten[i]);
            }
        }

        // Solange die Karte noch nicht oben klebt: Legende verstecken
        story.classList.toggle("vor-start", masse.story - y > 1);

        const letzter = punkte.length - 1;
        setze(legende, "--fortschritt", stand / letzter);

        punkte.forEach((punkt, i) => {
            punkt.classList.toggle("is-on", stand >= i - 0.001);
            punkt.classList.toggle("is-active", Math.floor(stand + 0.001) === i);
        });
    }

    /* ---------- 7. Strassen und Gebäude wachsen mit dem Scrollen ---------- */

    // Wert nur setzen, wenn er sich geändert hat
    const letzteWerte = new Map();
    function setze(el, name, wert) {
        const text = String(Math.round(wert * 1000) / 1000);
        const alt = letzteWerte.get(el) || {};
        if (alt[name] === text) return;
        alt[name] = text;
        letzteWerte.set(el, alt);
        if (name === "opacity") el.style.opacity = text;
        else el.style.setProperty(name, text);
    }

    // Wie weit ist die Bildschirmmitte durch Textkarte Nr. nr? (0 bis 1)
    function fortschrittIn(nr, y, von, bis) {
        const k = masse.schritte[nr - 1];
        const p = (masse.hoehe / 2 - (k.top - y + k.h * von)) / (k.h * (bis - von));
        return Math.min(1, Math.max(0, p));
    }

    function wachsen(y, zoomt) {
        // Strassen: in den ersten 60 % von Karte 4
        setze(roads2, "--zeichnen", fortschrittIn(4, y, 0, 0.6));

        // Gebäude: 8 Gruppen nacheinander, am Schluss schnell der Rest
        const g = fortschrittIn(5, y, 0, 0.8);
        const anzahl = haeuser.length - 1;
        haeuser.forEach((haus, i) => {
            const start = i < anzahl ? (i / anzahl) * 0.8 : 0.85;
            const sichtbar = zoomt ? 1 : Math.min(1, Math.max(0, (g - start) / 0.15));
            setze(haus, "opacity", sichtbar);
        });
    }

    /* ---------- 8. Handy: Text ausblenden, bevor er die Leiste erreicht ---------- */
    function textAusblenden(y) {
        let sichtbar = 1;
        masse.texte.forEach((top, i) => {
            sichtbar = Math.min(1, Math.max(0, (top - y - masse.grenze) / 80));
            setze(texte[i], "--sichtbar", sichtbar);
        });
        const letzterTop = masse.texte[masse.texte.length - 1] - y;
        story.classList.toggle("fertig", sichtbar === 0 && letzterTop < masse.grenze);
    }

    /* ---------- 9. Weich nachziehen ----------
       Früher hat eine CSS-Transition geglättet. Die startet aber bei jedem
       Scroll-Bild neu und stockt dann. Jetzt läuft der Zoom dem Ziel einfach
       ein Stück nach: pro Bild holt er einen Teil des Abstands auf.
       So ist es gleich weich, egal wie unregelmässig gescrollt wird. */
    const wenigBewegung = window.matchMedia("(prefers-reduced-motion: reduce)");
    let pJetzt = 0;
    let letzteZeit = 0;
    let laeuft = false;

    function bild(zeit) {
        const y = window.scrollY;
        const pZiel = zoomZiel(y);

        // Wie viel vom Abstand holen wir auf? Hängt von der Zeit seit dem letzten Bild ab,
        // damit es bei 60 Hz und 120 Hz gleich schnell ist.
        const dt = letzteZeit ? Math.min(64, zeit - letzteZeit) : 16;
        letzteZeit = zeit;
        const traegheit = masse.ansicht.handy ? 60 : 100;   // ms, Handy etwas direkter
        const k = wenigBewegung.matches ? 1 : 1 - Math.exp(-dt / traegheit);
        pJetzt += (pZiel - pJetzt) * k;
        if (Math.abs(pZiel - pJetzt) < 0.0005) pJetzt = pZiel;

        zoomAnwenden(pJetzt);
        legendeFuellen(y);
        wachsen(y, pJetzt > 0);
        textAusblenden(y);

        // Noch nicht angekommen? Nächstes Bild weiterrechnen.
        if (pJetzt !== pZiel) {
            requestAnimationFrame(bild);
        } else {
            laeuft = false;
            letzteZeit = 0;
        }
    }

    function anstossen() {
        if (laeuft) return;
        laeuft = true;
        requestAnimationFrame(bild);
    }

    // Neu messen, wenn sich Grössen ändern (Fenster, Handy-Adressleiste, Schrift geladen)
    function neuMessen() {
        messen();
        anstossen();
    }

    /* ---------- Zoom-Bilder vorher entpacken ----------
       Sonst entpackt der Browser das WebP erst im Moment, wo das Zoomen
       beginnt, und das erste Bild hängt kurz. */
    story.querySelectorAll(".zoom-bild img").forEach((bild) => {
        if (bild.decode) bild.decode().catch(() => {});
    });

    messen();
    window.addEventListener("scroll", anstossen, { passive: true });
    window.addEventListener("resize", neuMessen);
    window.addEventListener("load", neuMessen);
    if (document.fonts) document.fonts.ready.then(neuMessen);
    new ResizeObserver(neuMessen).observe(story);
    anstossen();
});
