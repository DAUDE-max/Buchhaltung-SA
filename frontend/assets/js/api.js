// Datenschicht aller Seiten.
// Vorerst Beispieldaten im localStorage. Sobald das Rust-Backend steht, wird nur der Inhalt
// dieser Funktionen gegen fetch('/api/…') getauscht – die Seiten merken davon nichts.
// Der Kommentar über jeder Funktion nennt den geplanten Endpunkt.

const SCHLUESSEL = 'buchhaltung-beispieldaten-v4';

// ---------- Beispieldaten ----------

const REGELN = [
    { id: 1, bezeichnung: 'Entlastungsleistung steuerfrei', steuersatz: 0, hinweis: 'Steuerfrei nach § 4 Nr. 16 UStG', aktiv: true },
    { id: 2, bezeichnung: 'Selbstzahler', steuersatz: 19, hinweis: '', aktiv: true },
];

function pos(text, menge, einheit, einzelpreis_cent, regel_id, manuell = false) {
    const regel = REGELN.find((r) => r.id === regel_id);
    return { text, menge, einheit, einzelpreis_cent, regel_id, steuersatz: regel.steuersatz, steuerhinweis: regel.hinweis, manuell };
}

// Beispielrechnung; monat = Leistungsmonat 'JJJJ-MM'
function rg(id, nummer, typ, status, datum, monat, patient_id, empfaenger_kt_id, bezahlt_am, positionen) {
    const [j, m] = monat.split('-').map(Number);
    const letzter = new Date(j, m, 0).getDate();
    return {
        id, nummer, typ, status, datum, leistung_von: `${monat}-01`, leistung_bis: `${monat}-${letzter}`,
        patient_id, empfaenger_kt_id, storno_von: null, gesendet_am: nummer ? datum : null, bezahlt_am, positionen,
    };
}

// Platzhalter für eine Stornorechnung – wird aus dem Original gebaut (gleiche Positionen, negative Mengen)
function storno(id, nummer, datum, original_id, bezahlt_am) {
    return { id, nummer, datum, storno_von_id: original_id, bezahlt_am };
}

function stornoAus(s, alle) {
    const o = alle.find((r) => r.id === s.storno_von_id);
    return {
        ...o, id: s.id, nummer: s.nummer, status: 'gesendet', datum: s.datum, gesendet_am: s.datum,
        storno_von: o.nummer, bezahlt_am: s.bezahlt_am,
        positionen: o.positionen.map((p) => ({ ...p, menge: -p.menge })),
    };
}

function beispieldaten() {
    return {
        // versteuerung: 'ist' = USt fällig bei Zahlungseingang, 'soll' = bei Rechnungsdatum
        einstellungen: { voranmeldung: 'quartal', versteuerung: 'ist' },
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
        patienten: [
            { id: 1, name: 'Huber, Anna', anschrift: 'Lindenweg 4\n85049 Ingolstadt', email: 'anna.huber@example.de', versichertennr: 'A123456789', kostentraeger_id: 1, steuerregel_id: null, aktiv: true },
            { id: 2, name: 'Maier, Karl', anschrift: 'Am Bach 12\n85051 Ingolstadt', email: 'k.maier@example.de', versichertennr: '', kostentraeger_id: 3, steuerregel_id: null, aktiv: true },
            { id: 3, name: 'Schneider, Erna', anschrift: 'Rosenstraße 8\n85055 Ingolstadt', email: '', versichertennr: 'D987654321', kostentraeger_id: 2, steuerregel_id: null, aktiv: true },
            { id: 4, name: 'Becker, Helga', anschrift: 'Gartenstraße 3\n85049 Ingolstadt', email: 'helga.becker@example.de', versichertennr: 'A555444333', kostentraeger_id: 1, steuerregel_id: 2, aktiv: true },
            { id: 5, name: 'Wagner, Josef', anschrift: 'Feldweg 9\n85053 Ingolstadt', email: 'j.wagner@example.de', versichertennr: '', kostentraeger_id: 3, steuerregel_id: null, aktiv: false },
            { id: 6, name: 'Fischer, Gerda', anschrift: 'Schulstraße 15\n85049 Ingolstadt', email: 'gerda.fischer@example.de', versichertennr: '', kostentraeger_id: 3, steuerregel_id: null, aktiv: true },
            { id: 7, name: 'Weber, Hans', anschrift: 'Donaustraße 22\n85051 Ingolstadt', email: 'h.weber@example.de', versichertennr: 'A777888999', kostentraeger_id: 1, steuerregel_id: null, aktiv: true },
        ],
        // Zwei Quartale, damit Auswertung und Übersicht etwas zeigen. Heute = Ende November 2026.
        // Regel 1 = 0 % (Entlastungsleistung), Regel 2 = 19 % (Selbstzahler)
        rechnungen: [
            // --- Q3: versendet und bezahlt ---
            rg(1, '2026-0031', 'erechnung', 'gesendet', '2026-07-08', '2026-06', 1, 1, '2026-07-21',
                [pos('Alltagsbegleitung', 10, 'h', 3500, 1)]),
            rg(2, '2026-0032', 'privat', 'gesendet', '2026-08-05', '2026-07', 2, null, '2026-08-14',
                [pos('Alltagsbegleitung', 6, 'h', 3000, 2), pos('Fahrtkosten', 30, 'km', 30, 2)]),
            rg(3, '2026-0033', 'privat', 'gesendet', '2026-09-03', '2026-08', 6, null, '2026-09-12',
                [pos('Hauswirtschaftliche Unterstützung', 5, 'h', 3200, 2)]),
            // Rechnung aus Q3, Geld kam erst im Oktober: zählt bei Ist-Versteuerung in Q4
            rg(4, '2026-0034', 'erechnung', 'gesendet', '2026-09-04', '2026-08', 7, 1, '2026-10-02',
                [pos('Alltagsbegleitung', 8, 'h', 3500, 1)]),
            // --- Q4: bezahlt ---
            rg(5, '2026-0035', 'erechnung', 'gesendet', '2026-10-06', '2026-09', 1, 1, '2026-10-20',
                [pos('Alltagsbegleitung', 12, 'h', 3500, 1), pos('Begleitung zu Arztterminen', 2, 'h', 3500, 1)]),
            // Becker zahlt trotz AOK selbst 19 % (abweichende Regel beim Patienten)
            rg(6, '2026-0036', 'privat', 'gesendet', '2026-10-07', '2026-09', 4, null, '2026-10-15',
                [pos('Begleitung zu Arztterminen', 3, 'h', 3200, 2)]),
            // bezahlt, später storniert – die Erstattung (2026-0044) steht noch aus
            rg(7, '2026-0037', 'privat', 'storniert', '2026-10-09', '2026-09', 6, null, '2026-10-30',
                [pos('Hauswirtschaftliche Unterstützung', 4, 'h', 3200, 2)]),
            // --- Q4: offen ---
            // seit über 14 Tagen offen → in der Übersicht markiert
            rg(8, '2026-0038', 'privat', 'gesendet', '2026-11-03', '2026-10', 2, null, null,
                [pos('Alltagsbegleitung', 6, 'h', 3000, 2), pos('Fahrtkosten', 20, 'km', 30, 2)]),
            // nie bezahlt, storniert durch 2026-0041 – hier fließt kein Geld
            rg(9, '2026-0039', 'privat', 'storniert', '2026-11-05', '2026-10', 2, null, null,
                [pos('Alltagsbegleitung', 4, 'h', 3000, 2)]),
            rg(10, '2026-0040', 'erechnung', 'gesendet', '2026-11-10', '2026-10', 1, 1, '2026-11-20',
                [pos('Alltagsbegleitung', 8, 'h', 3500, 1), pos('Hauswirtschaftliche Unterstützung', 4, 'h', 3500, 1)]),
            storno(11, '2026-0041', '2026-11-12', 9, null),
            rg(12, '2026-0042', 'privat', 'gesendet', '2026-11-25', '2026-11', 6, null, null,
                [pos('Hauswirtschaftliche Unterstützung', 4, 'h', 3200, 2)]),
            rg(13, '2026-0043', 'erechnung', 'gesendet', '2026-11-26', '2026-11', 3, 2, null,
                [pos('Alltagsbegleitung', 6, 'h', 3500, 1), pos('Fahrtkosten', 42, 'km', 30, 1)]),
            // Storno einer bezahlten Rechnung → „Erstattung offen“
            storno(14, '2026-0044', '2026-11-27', 7, null),
            // --- Entwürfe ---
            rg(15, null, 'privat', 'entwurf', '2026-11-27', '2026-11', 4, null, null,
                [pos('Begleitung zum Friseur', 2, 'h', 3200, 2)]),
            rg(16, null, 'erechnung', 'entwurf', '2026-11-28', '2026-11', 7, 1, null,
                [pos('Alltagsbegleitung', 8, 'h', 3500, 1)]),
        ].map((r, _, alle) => (r.storno_von_id ? stornoAus(r, alle) : r)),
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
    const { absender, einstellungen, steuerregeln, kostentraeger, patienten } = speicher;
    return kopie({ absender, einstellungen, steuerregeln, kostentraeger, patienten });
}

const LISTEN = { patient: 'patienten', kostentraeger: 'kostentraeger', steuerregel: 'steuerregeln' };

// POST /api/{typ} (neu) bzw. PUT /api/{typ}/{id}
export async function stammSpeichern(typ, eintrag) {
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

// Kaskade: eigene Regel des Patienten, sonst Standardregel seines Kostenträgers
// GET /api/patienten/{id}/steuerregel
export async function steuerregelFuer(patient_id) {
    const patient = speicher.patienten.find((p) => p.id === patient_id);
    if (!patient) return null;
    const kt = speicher.kostentraeger.find((k) => k.id === patient.kostentraeger_id);
    const regel_id = patient.steuerregel_id ?? kt.steuerregel_id;
    return {
        regel: kopie(speicher.steuerregeln.find((r) => r.id === regel_id)),
        quelle: patient.steuerregel_id ? 'aus Patient' : `aus Kostenträger ${kt.name}`,
    };
}

export function empfaengerVon(rechnung, stamm = speicher) {
    if (rechnung.empfaenger_kt_id) {
        const kt = stamm.kostentraeger.find((k) => k.id === rechnung.empfaenger_kt_id);
        return { name: kt.name, anschrift: kt.anschrift, email: kt.email, ist_kasse: true };
    }
    const p = stamm.patienten.find((x) => x.id === rechnung.patient_id);
    return { name: p.name, anschrift: p.anschrift, email: p.email, ist_kasse: false };
}

// ---------- Berechnung ----------

// Einzige Stelle, an der gerechnet wird (später domain/berechnung.rs). Alles in Cent.
// POST /api/berechnen
export async function berechnen(positionen) {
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

// ---------- Rechnungen ----------

// GET /api/rechnungen
export async function rechnungen() {
    const liste = [];
    for (const r of speicher.rechnungen) {
        const summe = await berechnen(r.positionen);
        const patient = speicher.patienten.find((p) => p.id === r.patient_id);
        liste.push({ ...kopie(r), empfaenger: empfaengerVon(r).name, patient: patient.name, brutto_cent: summe.brutto_cent, offen: istOffen(r) });
    }
    return liste;
}

// GET /api/rechnungen/{id}
export async function rechnung(id) {
    const r = finde(speicher.rechnungen, id, 'Rechnung');
    const storno = speicher.rechnungen.find((x) => x.storno_von === r.nummer && r.nummer);
    const original = r.storno_von ? speicher.rechnungen.find((x) => x.nummer === r.storno_von) : null;
    return {
        ...kopie(r),
        offen: istOffen(r),
        storniert_durch: storno?.nummer ?? null,
        // Storno einer nie bezahlten Rechnung: es fließt kein Geld (anderer Text auf dem Blatt)
        original_bezahlt: original ? Boolean(original.bezahlt_am) : null,
    };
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
// Nur diese Felder darf ein Entwurf ändern. Status, Nummer, Datum und Zahlung setzen allein
// senden(), stornieren() und bezahltSetzen() – sonst ließe sich die Bestätigung umgehen.
const ENTWURF_FELDER = ['typ', 'patient_id', 'empfaenger_kt_id', 'leistung_von', 'leistung_bis', 'positionen'];
const nurEntwurfFelder = (e) => Object.fromEntries(ENTWURF_FELDER.filter((f) => f in e).map((f) => [f, kopie(e[f])]));

export async function speichern(entwurf) {
    if (entwurf.id) {
        const r = finde(speicher.rechnungen, entwurf.id, 'Rechnung');
        if (r.status !== 'entwurf') throw new Error('Bereits versendet – nicht mehr änderbar');
        Object.assign(r, nurEntwurfFelder(entwurf));
        sichern();
        return r.id;
    }
    const neu = { ...nurEntwurfFelder(entwurf), id: naechsteId(speicher.rechnungen), nummer: null, status: 'entwurf', datum: heute(), storno_von: null, gesendet_am: null, bezahlt_am: null };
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
        bezahlt_am: null,
        positionen: r.positionen.map((p) => ({ ...p, menge: -p.menge })),
    };
    r.status = 'storniert';
    speicher.rechnungen.push(storno);
    sichern();
    return storno.id;
}

// ---------- Zahlungseingang ----------

// Wartet die Rechnung auf Geld (bzw. eine Stornorechnung auf die Erstattung)?
// Stornos unbezahlter Rechnungen gleichen nur aus – dort fließt nie Geld.
function istOffen(r) {
    if (r.status !== 'gesendet' || r.bezahlt_am) return false;
    if (!r.storno_von) return true;
    const original = speicher.rechnungen.find((x) => x.nummer === r.storno_von);
    return Boolean(original?.bezahlt_am);
}

// Ein Klick, keine Rückfrage – rückgängig machen geht mit bezahlt = false
// POST /api/rechnungen/{id}/bezahlt  { bezahlt }
export async function bezahltSetzen(id, bezahlt) {
    const r = finde(speicher.rechnungen, id, 'Rechnung');
    if (bezahlt && !istOffen(r)) throw new Error('Diese Rechnung wartet auf keine Zahlung');
    if (!bezahlt && !r.bezahlt_am) return;
    // Zahlung eines stornierten Originals nicht mehr zurücknehmen – davon hängt die offene Erstattung ab
    if (!bezahlt && r.status !== 'gesendet') throw new Error('Rechnung ist storniert – Zahlung bleibt erfasst');
    r.bezahlt_am = bezahlt ? heute() : null;
    sichern();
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

// Ist-Versteuerung: Es zählt der Zahlungseingang (Stornos: die Erstattung).
// Soll-Versteuerung: Es zählt das Rechnungsdatum (Stornos: ihr eigenes Datum).
// GET /api/ust?zeitraum=2026-Q4
export async function ust(zeitraum) {
    const [von, bis] = zeitraumGrenzen(zeitraum);
    const ist = speicher.einstellungen.versteuerung === 'ist';
    const zeilen = new Map();
    for (const r of speicher.rechnungen) {
        const stichtag = ist ? r.bezahlt_am : r.nummer && r.datum;
        if (!stichtag || stichtag < von || stichtag > bis) continue;
        const summe = await berechnen(r.positionen);
        for (const g of summe.gruppen) {
            const storno = Boolean(r.storno_von);
            // Gruppiert nach Satz + Hinweis wie auf der Rechnung, NICHT nach Regel: eine von Hand auf 7 % gesetzte
            // Position unter einer 19-%-Regel muss in der 7-%-Zeile landen (die Voranmeldung fragt nach Sätzen)
            const schluessel = `${storno}|${g.steuersatz}|${g.hinweis}`;
            const regel = speicher.steuerregeln.find((x) => x.id === g.regel_id && x.steuersatz === g.steuersatz);
            const z = zeilen.get(schluessel) ?? { storno, bezeichnung: regel?.bezeichnung ?? `${g.steuersatz} %`, steuersatz: g.steuersatz, hinweis: g.hinweis, rechnungen: new Set(), netto_cent: 0, ust_cent: 0 };
            z.rechnungen.add(r.id);
            z.netto_cent += g.netto_cent;
            z.ust_cent += g.ust_cent;
            zeilen.set(schluessel, z);
        }
    }
    const liste = [...zeilen.values()]
        .map((z) => ({ ...z, rechnungen: z.rechnungen.size }))
        .sort((a, b) => a.storno - b.storno || a.steuersatz - b.steuersatz);
    return {
        zeitraum, von, bis,
        versteuerung: speicher.einstellungen.versteuerung,
        zeilen: liste,
        netto_cent: liste.reduce((s, z) => s + z.netto_cent, 0),
        ust_cent: liste.reduce((s, z) => s + z.ust_cent, 0),
    };
}

// ---------- Übersicht ----------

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
    // Offene Rechnungen: älteste zuerst, nach 14 Tagen überfällig
    const grenze = new Date();
    grenze.setDate(grenze.getDate() - 14);
    const ueberfaelligAb = `${grenze.getFullYear()}-${String(grenze.getMonth() + 1).padStart(2, '0')}-${String(grenze.getDate()).padStart(2, '0')}`;
    const offene = alle.filter((r) => r.offen)
        .map((r) => ({ ...r, ueberfaellig: r.datum < ueberfaelligAb }))
        .sort((a, b) => a.datum.localeCompare(b.datum));
    return {
        entwuerfe,
        offene,
        // Geld, das noch hereinkommt – offene Erstattungen (negativ) zählen nicht mit
        offen_cent: offene.filter((r) => r.brutto_cent > 0).reduce((s, r) => s + r.brutto_cent, 0),
        ust: await ust(zeitraum),
        frist: fristVon(zeitraum),
    };
}
