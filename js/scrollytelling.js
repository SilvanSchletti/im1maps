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

    /* ---------- 4. Herauszoomen mit dem Scrollen ----------
       Zwischen Schritt 5 (Gebäude) und Schritt 7 (ganze Insel)
       rechnen wir aus, wie weit man gescrollt hat: 0 = Anfang, 1 = Ende.
       Daraus ergibt sich der Zoom. So steuert das Scrollen den Zoom. */
    const karte = story.querySelector(".story-map");
    const zoomElemente = story.querySelectorAll("[data-zoom]");
    const schritt5 = story.querySelector('.story-step[data-step="5"]');
    const schritt7 = story.querySelector('.story-step[data-step="7"]');

    // Start- und Endansicht. x/y = Position auf der Karte (0–1), zoom = Vergrösserung.
    // Auf dem Handy: Start etwas tiefer (mehr Land über dem Text) und
    // am Schluss die Insel grösser, damit sie die Breite füllt.
    function ansicht() {
        // gleiche Bedingung wie die Media Query im CSS
        const handy = window.matchMedia("(max-width: 600px), (max-width: 900px) and (orientation: portrait)").matches;
        // Handy: die Küste (y ≈ 0.12) soll bei etwa 30 % der Bildschirmhöhe stehen,
        // egal wie hoch das Handy ist. Das rechnet den passenden Mittelpunkt aus.
        const hoehe = karte.offsetHeight / (handy ? 3 : 1);   // Höhe der "normalen" Karte
        const handyY = 0.12 + 0.2 * window.innerHeight / (5 * hoehe);
        return {
            basis: handy ? 3 : 1,   // Handy: Karte ist im CSS 3x grösser gebaut
            start: { zoom: 5, x: 0.494, y: handy ? handyY : 0.165 },
            ende:  handy ? { zoom: 1.35, x: 0.519, y: 0.47 }
                         : { zoom: 1,    x: 0.5,   y: 0.5  }
        };
    }

    function zoomen() {
        const mitte = window.innerHeight / 2;
        const a = schritt5.getBoundingClientRect();
        const b = schritt7.getBoundingClientRect();
        // Start: kurz nach Karte 5 (Gebäude), Ende: Mitte von Karte 7.
        // So ist das Relief ganz da, wenn sein Text in der Mitte steht.
        const anfang = a.top + a.height * 0.8;
        const ende = b.top + b.height / 2;

        // Fortschritt 0 bis 1 (davor 0, danach 1)
        let p = (mitte - anfang) / (ende - anfang);
        p = Math.min(1, Math.max(0, p));

        const { basis, start: s0, ende: s1 } = ansicht();

        // Zoom gleichmässig vom Start- zum Endwert (mit Potenz)
        const zoom = s0.zoom * Math.pow(s1.zoom / s0.zoom, p);

        // Mittelpunkt so wählen, dass um einen festen Punkt herausgezoomt wird.
        // So rutscht die Karte nicht zuerst zur Seite, sondern geht gleichmässig raus.
        const anteil = (1 / s1.zoom - 1 / zoom) / (1 / s1.zoom - 1 / s0.zoom); // 1 = Start, 0 = Ende
        const x = s1.x + (s0.x - s1.x) * anteil;
        const y = s1.y + (s0.y - s1.y) * anteil;

        story.classList.toggle("is-zooming", p > 0);   // Beschriftungen ausblenden

        // Nur neu setzen, wenn sich etwas geändert hat (spart Arbeit beim Scrollen)
        const neu = `scale(${(zoom / basis).toFixed(4)}) translate(${((0.5 - x) * 100).toFixed(3)}%, ${((0.5 - y) * 100).toFixed(3)}%)`;
        if (neu !== karte.style.transform) karte.style.transform = neu;

        // Ebenen mit data-zoom erscheinen erst ab diesem Fortschritt (z.B. Relief bei 1/3)
        zoomElemente.forEach((el) => {
            const ab = Number(el.dataset.zoom);
            el.classList.toggle("is-on", p >= ab);
            el.classList.toggle("is-active", p >= ab && p < 1);   // Legende: orange während dem Zoom
        });
    }

    /* ---------- 5. Legende: Linie füllt sich ----------
       Jeder Punkt gehört zu einer Textkarte. Wir schauen, zwischen
       welchen zwei Karten die Bildschirmmitte gerade liegt, und füllen
       die Linie entsprechend. */
    const legende = story.querySelector(".story-legend");
    const punkte = story.querySelectorAll(".story-legend li");
    const karten = story.querySelectorAll(".story-step");

    function legendeFuellen() {
        const mitte = window.innerHeight / 2;
        // Für jeden Punkt: wo auf dem Bildschirm er erreicht wird.
        // Schritte 1–5: sobald die Textkarte die Mitte erreicht, also genau
        // dann, wenn ihre Ebene eingeblendet wird (oberer Rand der Karte).
        // Relief und Ganze Insel: hängen am Zoom, darum Mitte der Karte.
        const mitten = [...karten].map((k, i) => {
            const r = k.getBoundingClientRect();
            return i < 5 ? r.top : r.top + r.height / 2;
        });

        // Wie viele Karten haben die Mitte schon überschritten (mit Kommastellen)
        let stand = 0;
        for (let i = 0; i < mitten.length - 1; i++) {
            if (mitte >= mitten[i + 1]) {
                stand = i + 1;
            } else if (mitte > mitten[i]) {
                stand = i + (mitte - mitten[i]) / (mitten[i + 1] - mitten[i]);
            }
        }

        // Solange die Karte noch nicht oben klebt: Legende verstecken.
        story.classList.toggle("vor-start", story.getBoundingClientRect().top > 1);

        const letzter = punkte.length - 1;
        setze(legende, "--fortschritt", stand / letzter);

        punkte.forEach((punkt, i) => {
            punkt.classList.toggle("is-on", stand >= i - 0.001);
            punkt.classList.toggle("is-active", Math.floor(stand + 0.001) === i);
        });
    }

    /* ---------- 6. Strassen und Gebäude wachsen mit dem Scrollen ----------
       Gleiches Prinzip wie beim Zoom: Fortschritt 0 bis 1 innerhalb
       einer Textkarte ausrechnen und ans CSS weitergeben. */
    const schritt4 = story.querySelector('.story-step[data-step="4"]');
    const haeuser = story.querySelectorAll(".gebaeude .haus");

    // Wert nur setzen, wenn er sich geändert hat. Jede Änderung zwingt den
    // Browser neu zu zeichnen – auf dem Handy spart das viel Ruckeln.
    const letzteWerte = new Map();              // merkt sich den letzten Wert pro Element
    function setze(el, name, wert) {
        const text = String(Math.round(wert * 1000) / 1000);
        const alt = letzteWerte.get(el) || {};
        if (alt[name] === text) return;
        alt[name] = text;
        letzteWerte.set(el, alt);
        if (name === "opacity") el.style.opacity = text;
        else el.style.setProperty(name, text);
    }

    // Wie weit ist die Bildschirmmitte durch eine Textkarte? (0 bis 1)
    // von/bis: Anteil der Kartenhöhe, z.B. 0 = oberer Rand, 1 = unterer Rand
    function fortschrittIn(step, von, bis) {
        const r = step.getBoundingClientRect();
        const mitte = window.innerHeight / 2;
        const p = (mitte - (r.top + r.height * von)) / (r.height * (bis - von));
        return Math.min(1, Math.max(0, p));
    }

    function wachsen() {
        // Strassen: werden in den ersten 60 % von Karte 4 gezeichnet,
        // damit sie fertig sind, bevor die Gebäude kommen
        setze(roads, "--zeichnen", fortschrittIn(schritt4, 0, 0.6));

        // Gebäude: die 8 Gruppen im sichtbaren Ausschnitt erscheinen
        // nacheinander (langsam), am Schluss kommt schnell der Rest.
        const g = fortschrittIn(schritt5, 0, 0.8);
        const zoomt = story.classList.contains("is-zooming");
        const anzahl = haeuser.length - 1;             // 8 Gruppen + Rest

        haeuser.forEach((haus, i) => {
            let start, dauer;
            if (i < anzahl) {
                start = (i / anzahl) * 0.8;            // Gruppe 1 bei 0, Gruppe 8 bei 0.7
                dauer = 0.15;
            } else {
                start = 0.85;                          // der Rest: zum Schluss
                dauer = 0.15;
            }
            const sichtbar = zoomt ? 1 : Math.min(1, Math.max(0, (g - start) / dauer));
            setze(haus, "opacity", sichtbar);
        });
    }

    /* ---------- 7. Handy: Text ausblenden, bevor er die Leiste erreicht ---------- */
    const texte = story.querySelectorAll(".story-card");

    function textAusblenden() {
        // Unterkante der Fortschrittsleiste + etwas Abstand.
        // offsetTop statt getBoundingClientRect: so bleibt die Grenze gleich,
        // auch wenn die Leiste am Schluss nach oben weggleitet.
        const grenze = legende.offsetTop + legende.offsetHeight + 16;
        let sichtbar = 1;
        texte.forEach((text) => {
            const oben = text.getBoundingClientRect().top;
            // Auf den letzten 80 px vor der Grenze von 1 auf 0 ausblenden
            sichtbar = Math.min(1, Math.max(0, (oben - grenze) / 80));
            setze(text, "--sichtbar", sichtbar);
        });

        // Erst wenn der letzte Text verschwunden ist: Leiste nach oben weg (Handy)
        const letzterText = texte[texte.length - 1];
        story.classList.toggle("fertig", sichtbar === 0 && letzterText.getBoundingClientRect().top < grenze);
    }

    // Alles neu rechnen
    function allesRechnen() {
        zoomen();
        legendeFuellen();
        wachsen();
        textAusblenden();
    }

    // Beim Scrollen neu rechnen, aber höchstens einmal pro Bild
    let wartet = false;
    window.addEventListener("scroll", () => {
        if (wartet) return;
        wartet = true;
        requestAnimationFrame(() => {
            allesRechnen();
            wartet = false;
        });
    });
    window.addEventListener("resize", allesRechnen);
    allesRechnen();
});
