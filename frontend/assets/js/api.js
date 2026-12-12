// Datenschicht aller Seiten.
// Vorerst Beispieldaten im localStorage. Sobald das Rust-Backend steht, wird nur der Inhalt
// dieser Funktionen gegen fetch('/api/…') getauscht – die Seiten merken davon nichts.
// Der Kommentar über jeder Funktion nennt den geplanten Endpunkt.

const SCHLUESSEL = 'buchhaltung-beispieldaten-v5';

// Es gibt nur diese beiden Sätze: 0 % (steuerfrei mit Befreiungsgrund) und 19 %
export const STEUERSAETZE = [0, 19];

// ---------- Beispieldaten ----------

const REGELN = [
    { id: 1, bezeichnung: 'Entlastungsleistung steuerfrei', steuersatz: 0, hinweis: 'Steuerfrei nach § 4 Nr. 16 UStG', aktiv: true },
    { id: 2, bezeichnung: 'Selbstzahler', steuersatz: 19, hinweis: '', aktiv: true },
];

function pos(text, menge, einheit, einzelpreis_cent, regel_id, manuell = false) {
    const regel = REGELN.find((r) => r.id === regel_id);
    return { text, menge, einheit, einzelpreis_cent, regel_id, steuersatz: regel.steuersatz, steuerhinweis: regel.hinweis, manuell };
}

// Zahlung bzw. Aufforderung der Beispieldaten; die ids vergibt beispieldaten() am Ende fortlaufend
const zahlung = (datum, betrag_cent, von) => ({ datum, betrag_cent, von });
const aufforderung = (datum, betrag_cent, weg) => ({ datum, betrag_cent, weg });

// Beispielrechnung; monat = Leistungsmonat 'JJJJ-MM'
function rg(id, nummer, typ, status, datum, monat, kunde_id, empfaenger_kt_id, positionen, zahlungen = [], aufforderungen = []) {
    const [j, m] = monat.split('-').map(Number);
    const letzter = new Date(j, m, 0).getDate();
    return {
        id, nummer, typ, status, datum, leistung_von: `${monat}-01`, leistung_bis: `${monat}-${letzter}`,
        kunde_id, empfaenger_kt_id, storno_von: null, gesendet_am: nummer ? datum : null, positionen, zahlungen, aufforderungen,
    };
}

// Platzhalter für eine Stornorechnung – wird aus dem Original gebaut (gleiche Positionen, negative Mengen).
// zahlungen = Erstattungen (negativ)
function storno(id, nummer, datum, original_id, zahlungen = []) {
    return { id, nummer, datum, storno_von_id: original_id, zahlungen };
}

function stornoAus(s, alle) {
    const o = alle.find((r) => r.id === s.storno_von_id);
    return {
        ...o, id: s.id, nummer: s.nummer, status: 'gesendet', datum: s.datum, gesendet_am: s.datum,
        storno_von: o.nummer, zahlungen: s.zahlungen, aufforderungen: [],
        positionen: o.positionen.map((p) => ({ ...p, menge: -p.menge })),
    };
}

function beispieldaten() {
    const rechnungen = [
        // --- Q3: versendet und bezahlt ---
        // Kasse zahlt alles: unter dem Entlastungsbetrag (131 € im Monat)
        rg(1, '2026-0031', 'erechnung', 'gesendet', '2026-07-08', '2026-06', 1, 1,
            [pos('Alltagsbegleitung', 3, 'h', 3500, 1), pos('Fahrtkosten', 20, 'km', 30, 1)],
            [zahlung('2026-07-21', 11100, 'kasse')]),
        // Selbstzahler mit 19 % – auch die Fahrtkosten
        rg(2, '2026-0032', 'privat', 'gesendet', '2026-08-05', '2026-07', 2, null,
            [pos('Alltagsbegleitung', 6, 'h', 3000, 2), pos('Fahrtkosten', 30, 'km', 30, 2)],
            [zahlung('2026-08-14', 22491, 'kunde')]),
        rg(3, '2026-0033', 'privat', 'gesendet', '2026-09-03', '2026-08', 6, null,
            [pos('Hauswirtschaftliche Unterstützung', 5, 'h', 3200, 2)],
            [zahlung('2026-09-12', 19040, 'kunde')]),
        // Kasse zahlt nur den Entlastungsbetrag, Kunde nach Aufforderung den Rest – beides erst im Oktober:
        // zählt bei Ist-Versteuerung in Q4, obwohl die Rechnung aus Q3 ist
        rg(4, '2026-0034', 'erechnung', 'gesendet', '2026-09-04', '2026-08', 7, 1,
            [pos('Alltagsbegleitung', 4, 'h', 3500, 1), pos('Fahrtkosten', 15, 'km', 30, 1)],
            [zahlung('2026-10-02', 13100, 'kasse'), zahlung('2026-10-20', 1350, 'kunde')],
            [aufforderung('2026-10-06', 1350, 'email')]),
        // --- Q4: bezahlt ---
        rg(5, '2026-0035', 'erechnung', 'gesendet', '2026-10-06', '2026-09', 1, 1,
            [pos('Alltagsbegleitung', 3.5, 'h', 3500, 1), pos('Fahrtkosten', 22, 'km', 30, 1)],
            [zahlung('2026-10-20', 12910, 'kasse')]),
        // Becker zahlt trotz AOK selbst 19 % (abweichende Regel beim Kunden)
        rg(6, '2026-0036', 'privat', 'gesendet', '2026-10-07', '2026-09', 4, null,
            [pos('Begleitung zu Arztterminen', 3, 'h', 3200, 2), pos('Fahrtkosten', 18, 'km', 30, 2)],
            [zahlung('2026-10-15', 12067, 'kunde')]),
        // bezahlt, später storniert – die Erstattung (2026-0043) steht noch aus
        rg(7, '2026-0037', 'privat', 'storniert', '2026-10-09', '2026-09', 6, null,
            [pos('Hauswirtschaftliche Unterstützung', 4, 'h', 3200, 2)],
            [zahlung('2026-10-30', 15232, 'kunde')]),
        // --- Q4: offen ---
        // Selbstzahler hat 100 € angezahlt, Rest offen und seit über 14 Tagen → in der Übersicht markiert.
        // Die Anzahlung zählt anteilig (Netto und 19 % USt) im Dezember.
        rg(8, '2026-0038', 'privat', 'gesendet', '2026-11-03', '2026-10', 2, null,
            [pos('Alltagsbegleitung', 6, 'h', 3000, 2), pos('Fahrtkosten', 20, 'km', 30, 2)],
            [zahlung('2026-12-05', 10000, 'kunde')]),
        // nie bezahlt, storniert durch 2026-0041 – hier fließt kein Geld
        rg(9, '2026-0039', 'privat', 'storniert', '2026-11-05', '2026-10', 2, null,
            [pos('Alltagsbegleitung', 4, 'h', 3000, 2)]),
        // Kasse hat den Entlastungsbetrag gezahlt, Aufforderung über den Rest ist per Mail raus, Kunde zahlt noch nicht
        rg(10, '2026-0040', 'erechnung', 'gesendet', '2026-11-10', '2026-10', 1, 1,
            [pos('Alltagsbegleitung', 4, 'h', 3500, 1), pos('Fahrtkosten', 24, 'km', 30, 1)],
            [zahlung('2026-11-27', 13100, 'kasse')],
            [aufforderung('2026-12-02', 1620, 'email')]),
        storno(11, '2026-0041', '2026-11-12', 9),
        // DAK hat nur teilweise gezahlt, noch keine Aufforderung. Schneider hat keine E-Mail → Aufforderung per Druck
        rg(12, '2026-0042', 'erechnung', 'gesendet', '2026-11-20', '2026-10', 3, 2,
            [pos('Alltagsbegleitung', 5, 'h', 3500, 1), pos('Fahrtkosten', 42, 'km', 30, 1)],
            [zahlung('2026-12-08', 13100, 'kasse')]),
        // Storno einer bezahlten Rechnung → „Erstattung offen“ über den gezahlten Betrag
        storno(13, '2026-0043', '2026-11-27', 7),
        // ganz neu und noch unbezahlt
        rg(14, '2026-0044', 'privat', 'gesendet', '2026-12-01', '2026-11', 6, null,
            [pos('Hauswirtschaftliche Unterstützung', 4, 'h', 3200, 2)]),
        // --- Entwürfe ---
        rg(15, null, 'privat', 'entwurf', '2026-12-03', '2026-11', 4, null,
            [pos('Begleitung zum Friseur', 2, 'h', 3200, 2)]),
        rg(16, null, 'erechnung', 'entwurf', '2026-12-05', '2026-11', 7, 1,
            [pos('Alltagsbegleitung', 3, 'h', 3500, 1), pos('Fahrtkosten', 16, 'km', 30, 1)]),
        rg(17, null, 'erechnung', 'entwurf', '2026-12-10', '2026-11', 3, 2,
            [pos('Alltagsbegleitung', 4, 'h', 3500, 1)]),
    ].map((r, _, alle) => (r.storno_von_id ? stornoAus(r, alle) : r));

    // Zahlungen und Aufforderungen bekommen wie in der DB fortlaufende ids über alle Rechnungen
    let zid = 0;
    let aid = 0;
    for (const r of rechnungen) {
        r.zahlungen = r.zahlungen.map((z) => ({ id: ++zid, ...z }));
        r.aufforderungen = r.aufforderungen.map((a) => ({ id: ++aid, ...a }));
    }

    return {
        einstellungen: { voranmeldung: 'quartal' },
        // naechste: von Hand gesetzte nächste Nummer (null = automatisch), protokoll: jede Änderung
        nummernkreis: { naechste: null, protokoll: [] },
        absender: {
            name: 'Seniorenassistenz Muster', strasse: 'Musterstraße 1', ort: '85049 Ingolstadt',
            email: 'info@seniorenassistenz-muster.de', steuernummer: '124/123/12345',
            bank: 'Musterbank', iban: 'DE02 1203 0000 0000 2020 51',
        },
        steuerregeln: structuredClone(REGELN),
        kostentraeger: [
            { id: 1, name: 'AOK Bayern', art: 'pflegekasse', ik_nummer: '108310400', anschrift: 'Carl-Wery-Straße 28\n81739 München', email: 'rechnungen@aok-beispiel.de', steuerregel_id: 1, aktiv: true },
            { id: 2, name: 'DAK-Gesundheit', art: 'pflegekasse', ik_nummer: '101560000', anschrift: 'Nagelsweg 27–31\n20097 Hamburg', email: 'rechnungen@dak-beispiel.de', steuerregel_id: 1, aktiv: true },
            { id: 3, name: 'Selbstzahler', art: 'selbstzahler', ik_nummer: '', anschrift: '', email: '', steuerregel_id: 2, aktiv: true },
        ],
        kunden: [
            { id: 1, name: 'Huber, Anna', anschrift: 'Lindenweg 4\n85049 Ingolstadt', email: 'anna.huber@example.de', versichertennr: 'A123456789', kostentraeger_id: 1, steuerregel_id: null, aktiv: true },
            { id: 2, name: 'Maier, Karl', anschrift: 'Am Bach 12\n85051 Ingolstadt', email: 'k.maier@example.de', versichertennr: '', kostentraeger_id: 3, steuerregel_id: null, aktiv: true },
            // ohne E-Mail: Zahlungsaufforderungen gehen per Druck
            { id: 3, name: 'Schneider, Erna', anschrift: 'Rosenstraße 8\n85055 Ingolstadt', email: '', versichertennr: 'D987654321', kostentraeger_id: 2, steuerregel_id: null, aktiv: true },
            { id: 4, name: 'Becker, Helga', anschrift: 'Gartenstraße 3\n85049 Ingolstadt', email: 'helga.becker@example.de', versichertennr: 'A555444333', kostentraeger_id: 1, steuerregel_id: 2, aktiv: true },
            { id: 5, name: 'Wagner, Josef', anschrift: 'Feldweg 9\n85053 Ingolstadt', email: 'j.wagner@example.de', versichertennr: '', kostentraeger_id: 3, steuerregel_id: null, aktiv: false },
            { id: 6, name: 'Fischer, Gerda', anschrift: 'Schulstraße 15\n85049 Ingolstadt', email: 'gerda.fischer@example.de', versichertennr: '', kostentraeger_id: 3, steuerregel_id: null, aktiv: true },
            { id: 7, name: 'Weber, Hans', anschrift: 'Donaustraße 22\n85051 Ingolstadt', email: 'h.weber@example.de', versichertennr: 'A777888999', kostentraeger_id: 1, steuerregel_id: null, aktiv: true },
        ],
        // Zwei Quartale, damit Auswertung und Übersicht etwas zeigen. Heute = 11.12.2026.
        // Regel 1 = 0 % (Entlastungsleistung, Fahrtkosten als Nebenleistung ebenso), Regel 2 = 19 % (Selbstzahler)
        rechnungen,
    };
}

// ---------- Speicher ----------

let speicher = laden();

function laden() {
    try {
        const text = localStorage.getItem(SCHLUESSEL);
        if (text) return JSON.parse(text);
    } catch {
        // localStorage gesperrt oder kaputt: mit frischen Beispieldaten weiterarbeiten
    }
    return beispieldaten();
}

function sichern() {
    try {
        localStorage.setItem(SCHLUESSEL, JSON.stringify(speicher));
    } catch {
        // Ohne localStorage gehen Änderungen beim Neuladen verloren
    }
}

const kopie = (wert) => structuredClone(wert);

// Kaufmännisch runden, symmetrisch um 0: 1,5 → 2 und −1,5 → −2.
// Math.round rundet −1,5 auf −1 – dann hebt ein Storno das Original nicht auf den Cent genau auf.
const runden = (x) => Math.sign(x) * Math.round(Math.abs(x));

function finde(liste, id, was) {
    const eintrag = liste.find((x) => x.id === id);
    if (!eintrag) throw new Error(`${was} nicht gefunden`);
    return eintrag;
}
const naechsteId = (liste) => Math.max(0, ...liste.map((x) => x.id)) + 1;

export function heute() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function beispieldatenZuruecksetzen() {
    speicher = beispieldaten();
    sichern();
}

// ---------- Stammdaten ----------

// GET /api/stammdaten
export async function stammdaten() {
    const { absender, einstellungen, steuerregeln, kostentraeger, kunden } = speicher;
    return kopie({ absender, einstellungen, steuerregeln, kostentraeger, kunden });
}

const LISTEN = { kunde: 'kunden', kostentraeger: 'kostentraeger', steuerregel: 'steuerregeln' };

// POST /api/{typ} (neu) bzw. PUT /api/{typ}/{id}
export async function stammSpeichern(typ, eintrag) {
    if (typ === 'steuerregel' && !STEUERSAETZE.includes(eintrag.steuersatz)) throw new Error('Steuersatz muss 0 oder 19 % sein');
    const liste = speicher[LISTEN[typ]];
    if (eintrag.id) {
        const i = liste.findIndex((x) => x.id === eintrag.id);
        if (i < 0) throw new Error('Eintrag nicht gefunden');
        liste[i] = { ...liste[i], ...kopie(eintrag) };
    } else {
        eintrag = { ...kopie(eintrag), id: naechsteId(liste), aktiv: true };
        liste.push(eintrag);
    }
    sichern();
    return eintrag.id;
}

// Benutzte Stammdaten werden nie gelöscht, nur deaktiviert: Rechnungen verweisen 8 Jahre lang auf sie
// POST /api/{typ}/{id}/aktiv
export async function stammAktivSetzen(typ, id, aktiv) {
    finde(speicher[LISTEN[typ]], id, 'Eintrag').aktiv = aktiv;
    sichern();
}

// PUT /api/absender
export async function absenderSpeichern(absender) {
    speicher.absender = kopie(absender);
    sichern();
}

// PUT /api/einstellungen
export async function einstellungenSpeichern(einstellungen) {
    speicher.einstellungen = { ...speicher.einstellungen, ...kopie(einstellungen) };
    sichern();
}

// Kaskade: eigene Regel des Kunden, sonst Standardregel seines Kostenträgers
// GET /api/kunden/{id}/steuerregel
export async function steuerregelFuer(kunde_id) {
    const kunde = speicher.kunden.find((k) => k.id === kunde_id);
    if (!kunde) return null;
    const kt = speicher.kostentraeger.find((k) => k.id === kunde.kostentraeger_id);
    const regel_id = kunde.steuerregel_id ?? kt.steuerregel_id;
    return {
        regel: kopie(speicher.steuerregeln.find((r) => r.id === regel_id)),
        quelle: kunde.steuerregel_id ? 'aus Kunde' : `aus Kostenträger ${kt.name}`,
    };
}

export function empfaengerVon(rechnung, stamm = speicher) {
    if (rechnung.empfaenger_kt_id) {
        const kt = stamm.kostentraeger.find((k) => k.id === rechnung.empfaenger_kt_id);
        return { name: kt.name, anschrift: kt.anschrift, email: kt.email, ist_kasse: true };
    }
    const k = stamm.kunden.find((x) => x.id === rechnung.kunde_id);
    return { name: k.name, anschrift: k.anschrift, email: k.email, ist_kasse: false };
}

// ---------- Berechnung ----------

// Einzige Stelle, an der gerechnet wird (später domain/berechnung.rs). Alles in Cent.
function rechne(positionen) {
    const zeilen = positionen.map((p) => ({ ...p, netto_cent: runden(Number(p.menge) * p.einzelpreis_cent) }));
    const gruppen = new Map();
    for (const z of zeilen) {
        const schluessel = `${z.steuersatz}|${z.steuerhinweis}`;
        const g = gruppen.get(schluessel) ?? { regel_id: z.regel_id, steuersatz: z.steuersatz, hinweis: z.steuerhinweis, netto_cent: 0 };
        g.netto_cent += z.netto_cent;
        gruppen.set(schluessel, g);
    }
    const liste = [...gruppen.values()].map((g) => ({ ...g, ust_cent: runden((g.netto_cent * g.steuersatz) / 100) }));
    const netto_cent = liste.reduce((s, g) => s + g.netto_cent, 0);
    const ust_cent = liste.reduce((s, g) => s + g.ust_cent, 0);
    return { zeilen, gruppen: liste, netto_cent, ust_cent, brutto_cent: netto_cent + ust_cent };
}

// POST /api/berechnen
export async function berechnen(positionen) {
    const answer = await fetch('/api/berechnen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json'},
        body: JSON.stringify(positionen)
    });
    if(!answer.ok) throw new Error(`Berechnung fehlgeschlagen(${answer.status})`);
    return answer.json();
}

// ---------- Rechnungen ----------

const summeZahlungen = (r) => r.zahlungen.reduce((s, z) => s + z.betrag_cent, 0);

// Abgeleitete Felder jeder Rechnung in der API-Antwort (ARCHITEKTUR.md §8).
// „Bezahlt“ ist kein Status, sondern folgt aus den Zahlungen.
function zahlungsstand(r) {
    const brutto_cent = rechne(r.positionen).brutto_cent;
    const original = r.storno_von ? speicher.rechnungen.find((x) => x.nummer === r.storno_von) : null;
    // Storno: erstattet wird nur, was aufs Original tatsächlich gezahlt wurde
    const original_bezahlt_cent = original ? summeZahlungen(original) : null;
    const soll_cent = original ? 0 - original_bezahlt_cent : brutto_cent; // 0 − x statt −x: kein −0 bei 0
    const bezahlt_cent = summeZahlungen(r);
    const rest_cent = soll_cent - bezahlt_cent;
    return { brutto_cent, soll_cent, bezahlt_cent, rest_cent, offen: r.status === 'gesendet' && rest_cent !== 0, original_bezahlt_cent };
}

function mitAbgeleitet(r) {
    const kunde = speicher.kunden.find((k) => k.id === r.kunde_id);
    const storno = r.nummer ? speicher.rechnungen.find((x) => x.storno_von === r.nummer) : null;
    return {
        ...kopie(r),
        empfaenger: empfaengerVon(r).name,
        kunde: kunde.name,
        storniert_durch: storno?.nummer ?? null,
        ...zahlungsstand(r),
    };
}

// GET /api/rechnungen
export async function rechnungen() {
    return speicher.rechnungen.map(mitAbgeleitet);
}

// GET /api/rechnungen/{id}
export async function rechnung(id) {
    return mitAbgeleitet(finde(speicher.rechnungen, id, 'Rechnung'));
}

// ---------- Nummernkreis ----------

const NUMMER = /^(\d{4})-(\d{4})$/;
const formatiere = (jahr, lfd) => `${jahr}-${String(lfd).padStart(4, '0')}`;

// Höchste vergebene laufende Nummer des aktuellen Jahres (0, wenn noch keine)
function letzteLaufende() {
    const jahr = heute().slice(0, 4);
    return speicher.rechnungen
        .filter((r) => r.nummer?.startsWith(jahr))
        .reduce((max, r) => Math.max(max, Number(r.nummer.slice(5))), 0);
}

// Nummern werden erst beim Senden vergeben, damit gelöschte Entwürfe keine Lücken reißen.
// Eine von Hand gesetzte Nummer gilt nur, solange sie höher ist als die automatische.
// GET /api/rechnungen/naechste-nummer
export async function naechsteNummer() {
    return naechsteNummerJetzt();
}

function naechsteNummerJetzt() {
    const jahr = heute().slice(0, 4);
    const automatisch = letzteLaufende() + 1;
    const gesetzt = NUMMER.exec(speicher.nummernkreis.naechste ?? '');
    const vonHand = gesetzt && gesetzt[1] === jahr ? Number(gesetzt[2]) : 0;
    return formatiere(jahr, Math.max(automatisch, vonHand));
}

// GET /api/nummernkreis
export async function nummernkreis() {
    const jahr = heute().slice(0, 4);
    const letzte = letzteLaufende();
    return {
        letzte: letzte ? formatiere(jahr, letzte) : null,
        kleinste: formatiere(jahr, letzte + 1),
        naechste: await naechsteNummer(),
        protokoll: kopie(speicher.nummernkreis.protokoll),
    };
}

// Nur Nummern ab „letzte vergebene + 1“ – kleinere würden doppelt vergeben.
// Entsteht eine Lücke, ist eine Begründung Pflicht (muss bei einer Prüfung erklärbar sein).
// PUT /api/nummernkreis  { naechste, begruendung }
export async function nummerSetzen(nummer, begruendung) {
    const jahr = heute().slice(0, 4);
    const treffer = NUMMER.exec(nummer);
    if (!treffer) throw new Error('Rechnungsnummer im Format JJJJ-NNNN angeben, z. B. 2026-0050.');
    if (treffer[1] !== jahr) throw new Error(`Die Nummer muss mit dem aktuellen Jahr ${jahr} beginnen.`);
    const alt = await naechsteNummer();
    if (nummer === alt) return;
    const kleinste = letzteLaufende() + 1;
    if (Number(treffer[2]) < kleinste) {
        throw new Error(`Nummern unter ${formatiere(jahr, kleinste)} sind schon vergeben oder würden doppelt vergeben.`);
    }
    if (Number(treffer[2]) > kleinste && !begruendung?.trim()) {
        throw new Error('Die neue Nummer lässt eine Lücke – bitte eine Begründung angeben.');
    }
    speicher.nummernkreis.naechste = Number(treffer[2]) === kleinste ? null : nummer;
    speicher.nummernkreis.protokoll.push({ datum: heute(), alt, neu: nummer, begruendung: begruendung?.trim() ?? '' });
    sichern();
}

// ---------- Rechnungen schreiben ----------

// POST /api/rechnungen (neu) bzw. PUT /api/rechnungen/{id}
// Nur diese Felder darf ein Entwurf ändern. Status, Nummer, Datum und Zahlungen setzen allein
// senden(), stornieren() und zahlungErfassen() – sonst ließe sich die Bestätigung umgehen.
const ENTWURF_FELDER = ['typ', 'kunde_id', 'empfaenger_kt_id', 'leistung_von', 'leistung_bis', 'positionen'];
const nurEntwurfFelder = (e) => Object.fromEntries(ENTWURF_FELDER.filter((f) => f in e).map((f) => [f, kopie(e[f])]));

export async function speichern(entwurf) {
    if (entwurf.positionen?.some((p) => !STEUERSAETZE.includes(p.steuersatz))) throw new Error('Steuersatz muss 0 oder 19 % sein');
    if (entwurf.id) {
        const r = finde(speicher.rechnungen, entwurf.id, 'Rechnung');
        if (r.status !== 'entwurf') throw new Error('Bereits versendet – nicht mehr änderbar');
        Object.assign(r, nurEntwurfFelder(entwurf));
        sichern();
        return r.id;
    }
    const neu = {
        ...nurEntwurfFelder(entwurf), id: naechsteId(speicher.rechnungen), nummer: null, status: 'entwurf', datum: heute(),
        storno_von: null, gesendet_am: null, zahlungen: [], aufforderungen: [],
    };
    speicher.rechnungen.push(neu);
    sichern();
    return neu.id;
}

// DELETE /api/rechnungen/{id}
export async function loeschen(id) {
    const r = finde(speicher.rechnungen, id, 'Rechnung');
    if (r.status !== 'entwurf') throw new Error('Nur Entwürfe können gelöscht werden');
    speicher.rechnungen = speicher.rechnungen.filter((x) => x.id !== id);
    sichern();
}

// POST /api/rechnungen/{id}/senden  { bestaetigung }
// Prüfen und Schreiben ohne await dazwischen: Zwei schnelle Klicks können sonst beide durch die Prüfung kommen.
// (Im Backend erledigt das eine Datenbank-Transaktion.)
export async function senden(id, bestaetigung) {
    const r = finde(speicher.rechnungen, id, 'Rechnung');
    if (r.status !== 'entwurf') throw new Error('Bereits versendet');
    if (!r.positionen?.length) throw new Error('Rechnung ohne Positionen');
    const nummer = naechsteNummerJetzt();
    // Der Server prüft die abgetippte Nummer selbst noch einmal
    if (bestaetigung !== nummer) throw new Error('Rechnungsnummer stimmt nicht');
    if (!empfaengerVon(r).email) throw new Error('Empfänger hat keine E-Mail-Adresse');
    Object.assign(r, { nummer, status: 'gesendet', datum: heute(), gesendet_am: heute() });
    sichern();
}

// POST /api/rechnungen/{id}/storno  { bestaetigung } → id der Stornorechnung
// Die Stornorechnung übernimmt keine Zahlungen: Ihr Soll ist minus das, was aufs Original gezahlt wurde.
export async function stornieren(id, bestaetigung) {
    const r = finde(speicher.rechnungen, id, 'Rechnung');
    if (r.status !== 'gesendet' || r.storno_von) throw new Error('Diese Rechnung kann nicht storniert werden');
    if (bestaetigung !== r.nummer) throw new Error('Rechnungsnummer stimmt nicht');
    if (!empfaengerVon(r).email) throw new Error('Empfänger hat keine E-Mail-Adresse – die Stornorechnung kann nicht verschickt werden');
    const storno = {
        ...kopie(r),
        id: naechsteId(speicher.rechnungen),
        nummer: naechsteNummerJetzt(),
        datum: heute(),
        gesendet_am: heute(),
        storno_von: r.nummer,
        zahlungen: [],
        aufforderungen: [],
        positionen: r.positionen.map((p) => ({ ...p, menge: -p.menge })),
    };
    r.status = 'storniert';
    speicher.rechnungen.push(storno);
    sichern();
    return storno.id;
}

// ---------- Zahlungen ----------

// ids über alle Rechnungen eindeutig, wie in der DB-Tabelle
const naechsteZahlungsId = () => naechsteId(speicher.rechnungen.flatMap((r) => r.zahlungen));

// Vorschlag für die nächste Zahlung (Dialog und Ein-Klick-Knopf „Bezahlt?“): der ganze Rest, heute.
// Geht die Rechnung an eine Kasse und hat die noch nichts gezahlt, kommt das Geld von ihr – sonst vom Kunden.
// rechnung = Antwort von rechnung()/rechnungen() (mit rest_cent). Reine Hilfsfunktion ohne Server.
export function zahlungsVorschlag(rechnung) {
    const kasseOffen = Boolean(rechnung.empfaenger_kt_id) && !rechnung.zahlungen.some((z) => z.von === 'kasse');
    return { datum: heute(), betrag_cent: rechnung.rest_cent, von: kasseOffen ? 'kasse' : 'kunde' };
}

// Ohne Rückfrage – zurücknehmen geht mit zahlungLoeschen(). Bei Stornos ist der Betrag negativ (Erstattung).
// Prüfreihenfolge und Texte gelten wörtlich auch fürs Backend.
// POST /api/rechnungen/{id}/zahlungen  { datum, betrag_cent, von } → { id }
export async function zahlungErfassen(id, { datum, betrag_cent, von }) {
    const r = finde(speicher.rechnungen, id, 'Rechnung');
    if (r.status === 'entwurf') throw new Error('Noch nicht versendet');
    if (r.status === 'storniert') throw new Error('Rechnung ist storniert');
    const { rest_cent } = zahlungsstand(r);
    if (rest_cent === 0) throw new Error('Diese Rechnung wartet auf keine Zahlung');
    if (!Number.isInteger(betrag_cent) || betrag_cent === 0) throw new Error('Betrag angeben');
    // Gleiches Vorzeichen wie der Rest und nicht mehr: keine Überzahlung, keine Erstattung auf eine Forderung
    if (Math.sign(betrag_cent) !== Math.sign(rest_cent) || Math.abs(betrag_cent) > Math.abs(rest_cent)) {
        throw new Error('Betrag ist höher als der offene Rest');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum ?? '')) throw new Error('Datum angeben');
    if (datum > heute()) throw new Error('Das Datum liegt in der Zukunft');
    if (von !== 'kasse' && von !== 'kunde') throw new Error('Zahler muss kasse oder kunde sein');
    const zahlung = { id: naechsteZahlungsId(), datum, betrag_cent, von };
    r.zahlungen.push(zahlung);
    sichern();
    return { id: zahlung.id };
}

// Nur solange die Rechnung versendet ist: Beim stornierten Original hängt die Erstattung an den Zahlungen
// DELETE /api/rechnungen/{id}/zahlungen/{zid}
export async function zahlungLoeschen(id, zahlungId) {
    const r = finde(speicher.rechnungen, id, 'Rechnung');
    if (r.status !== 'gesendet') throw new Error('Rechnung ist storniert – Zahlungen bleiben erfasst');
    if (!r.zahlungen.some((z) => z.id === zahlungId)) throw new Error('Zahlung nicht gefunden');
    r.zahlungen = r.zahlungen.filter((z) => z.id !== zahlungId);
    sichern();
}

// Zahlungsaufforderung über den Rest an den Kunden (Kasse hat ihren Teil gezahlt, der Rest bleibt beim Kunden).
// Per Mail, wenn der Kunde eine Adresse hat, sonst zum Ausdrucken. Mehrfach möglich (Erinnerung).
// Das Backend erzeugt dabei das Blatt als PDF und archiviert es (DOKUMENT.art = 'aufforderung').
// POST /api/rechnungen/{id}/aufforderung → { weg }
export async function aufforderungSenden(id) {
    const r = finde(speicher.rechnungen, id, 'Rechnung');
    if (r.status === 'entwurf') throw new Error('Noch nicht versendet');
    if (r.status === 'storniert') throw new Error('Rechnung ist storniert');
    if (!r.empfaenger_kt_id) throw new Error('Nur bei Rechnungen an einen Kostenträger');
    if (!r.zahlungen.some((z) => z.von === 'kasse')) throw new Error('Erst die Zahlung der Kasse erfassen');
    const { rest_cent } = zahlungsstand(r);
    if (rest_cent <= 0) throw new Error('Kein Rest offen');
    const kunde = finde(speicher.kunden, r.kunde_id, 'Kunde');
    const weg = kunde.email ? 'email' : 'druck';
    const neueId = naechsteId(speicher.rechnungen.flatMap((x) => x.aufforderungen));
    r.aufforderungen.push({ id: neueId, datum: heute(), betrag_cent: rest_cent, weg });
    sichern();
    return { weg };
}

// ---------- Auswertung ----------

// "2026-Q4", "2026-11" oder "2026" → erster und letzter Tag
export const GUELTIGER_ZEITRAUM = /^\d{4}(-Q[1-4]|-(0[1-9]|1[0-2]))?$/;

export function zeitraumGrenzen(zeitraum) {
    if (!GUELTIGER_ZEITRAUM.test(zeitraum)) throw new Error(`Ungültiger Zeitraum: ${zeitraum}`);
    const [jahr, teil] = zeitraum.split('-');
    let von = 1;
    let bis = 12;
    if (teil?.startsWith('Q')) {
        von = (Number(teil.slice(1)) - 1) * 3 + 1;
        bis = von + 2;
    } else if (teil) {
        von = bis = Number(teil);
    }
    const letzterTag = new Date(Number(jahr), bis, 0).getDate();
    return [`${jahr}-${String(von).padStart(2, '0')}-01`, `${jahr}-${String(bis).padStart(2, '0')}-${letzterTag}`];
}

// Ist-Versteuerung: Jede Zahlung zählt im Zeitraum ihres Datums, anteilig auf die Steuergruppen der Rechnung
// verteilt (Zahlung ÷ Brutto). Erstattungen zu Stornos sind negativ und mindern dieselbe Zeile.
// Unbezahlte Rechnungen zählen nicht – egal, wann sie geschrieben wurden.
// GET /api/ust?zeitraum=2026-Q4
export async function ust(zeitraum) {
    const [von, bis] = zeitraumGrenzen(zeitraum);
    const zeilen = new Map();
    for (const r of speicher.rechnungen) {
        const zahlungen = r.zahlungen.filter((z) => z.datum >= von && z.datum <= bis);
        if (!zahlungen.length) continue;
        const summe = rechne(r.positionen);
        if (summe.brutto_cent === 0) continue; // nichts zu verteilen (und keine Division durch 0)
        for (const g of summe.gruppen) {
            // Gruppiert nach Satz + Hinweis wie auf der Rechnung, NICHT nach Regel: eine von Hand auf 0 % gesetzte
            // Position unter einer 19-%-Regel muss in der 0-%-Zeile landen (die Voranmeldung fragt nach Sätzen)
            const schluessel = `${g.steuersatz}|${g.hinweis}`;
            const regel = speicher.steuerregeln.find((x) => x.id === g.regel_id && x.steuersatz === g.steuersatz);
            const z = zeilen.get(schluessel) ?? { bezeichnung: regel?.bezeichnung ?? `${g.steuersatz} %`, steuersatz: g.steuersatz, hinweis: g.hinweis, rechnungen: new Set(), netto_cent: 0, ust_cent: 0 };
            z.rechnungen.add(r.id);
            // Je Zahlung und Gruppe einzeln runden (symmetrisch) – so rechnet auch das Backend
            for (const zahlung of zahlungen) {
                z.netto_cent += runden((g.netto_cent * zahlung.betrag_cent) / summe.brutto_cent);
                z.ust_cent += runden((g.ust_cent * zahlung.betrag_cent) / summe.brutto_cent);
            }
            zeilen.set(schluessel, z);
        }
    }
    const liste = [...zeilen.values()]
        .map((z) => ({ ...z, rechnungen: z.rechnungen.size }))
        .sort((a, b) => a.steuersatz - b.steuersatz || a.hinweis.localeCompare(b.hinweis, 'de'));
    return {
        zeitraum, von, bis,
        zeilen: liste,
        netto_cent: liste.reduce((s, z) => s + z.netto_cent, 0),
        ust_cent: liste.reduce((s, z) => s + z.ust_cent, 0),
    };
}

// ---------- Übersicht ----------

const isoDatum = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// GET /api/uebersicht
export async function uebersicht() {
    const alle = await rechnungen();
    const entwuerfe = alle.filter((r) => r.status === 'entwurf').sort((a, b) => b.datum.localeCompare(a.datum));
    // Angezeigt wird die NÄCHSTE fällige Voranmeldung: Bis zum 10. ist das noch der vorige Zeitraum
    // (Anfang Dezember also November bzw. Anfang Januar Q4), danach der laufende.
    // Fällig am 10. des Monats nach Zeitraumende (ohne Dauerfristverlängerung).
    const quartal = speicher.einstellungen.voranmeldung === 'quartal';
    const zeitraumVon = (d) => (quartal
        ? `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    const fristVon = (z) => {
        const [j, m] = zeitraumGrenzen(z)[1].split('-').map(Number);
        const f = new Date(j, m, 10); // Monat m (1-basiert) als Index = Folgemonat
        return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-10`;
    };
    const jetzt = new Date();
    const laufend = zeitraumVon(jetzt);
    const vorher = zeitraumVon(new Date(Number(zeitraumGrenzen(laufend)[0].slice(0, 4)), Number(zeitraumGrenzen(laufend)[0].slice(5, 7)) - 2, 1));
    const zeitraum = heute() <= fristVon(vorher) ? vorher : laufend;
    // Offene Rechnungen: älteste zuerst. Überfällig 14 Tage nach Rechnungsdatum – ist eine Zahlungsaufforderung
    // raus, 14 Tage nach der letzten (dort steht das Zahlungsziel heute + 14 Tage)
    const grenze = new Date();
    grenze.setDate(grenze.getDate() - 14);
    const ueberfaelligAb = isoDatum(grenze);
    const offene = alle.filter((r) => r.offen)
        .map((r) => ({ ...r, ueberfaellig: (r.aufforderungen.at(-1)?.datum ?? r.datum) < ueberfaelligAb }))
        .sort((a, b) => a.datum.localeCompare(b.datum));
    return {
        entwuerfe,
        offene,
        // Geld, das noch hereinkommt – offene Erstattungen (negativ) zählen nicht mit
        offen_cent: offene.filter((r) => r.rest_cent > 0).reduce((s, r) => s + r.rest_cent, 0),
        ust: await ust(zeitraum),
        frist: fristVon(zeitraum),
    };
}
