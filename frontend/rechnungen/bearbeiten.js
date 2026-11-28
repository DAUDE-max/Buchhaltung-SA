// Formular für neue Rechnungen (/rechnungen/bearbeiten) und Entwürfe (/rechnungen/bearbeiten?id=5)
import * as api from '../assets/js/api.js';
import { bestaetigen } from '../assets/js/bestaetigen.js';
import { euro, vorlage, optionen } from '../assets/js/format.js';

// Deutsche Eingabe → Zahl: „35,50“, „35.50“, „1.234,5“ und „1234“ gehen; Unsinn wird NaN
// Deutsche Eingabe → Zahl. Erlaubt sind nur diese Formen, alles andere ist NaN (wird als Fehler gemeldet):
//   „35,50“ · „1.234,50“ · „1.234“ (Punkt mit genau drei Ziffern = Tausenderpunkt) · „35.5“ (Dezimalpunkt)
// So wird „1.234“ nicht still zu 1,23 €, und „1e3“ oder „0x10“ werden nicht angenommen.
function zahlAusText(text) {
    const t = text.trim().replace(/\s/g, '');
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
    if (/^-?\d+(,\d+)?$/.test(t)) return Number(t.replace(',', '.'));
    if (/^-?\d+\.\d{1,2}$/.test(t)) return Number(t);
    return NaN;
}

// Mengen mit bis zu 3 Nachkommastellen anzeigen – sonst sähe 0,125 h wie 0,13 h aus, gerechnet wird aber mit 0,125
const ZAHL = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 });
const PREIS = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const $ = (id) => document.getElementById(id);
const form = $('formular');
const STANDARD_LEISTUNGEN = ['Alltagsbegleitung', 'Hauswirtschaftliche Unterstützung', 'Begleitung zu Arztterminen', 'Fahrtkosten'];

function vormonat() {
    const d = new Date();
    const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), iso(new Date(d.getFullYear(), d.getMonth(), 0))];
}

// ---------- Laden ----------

const id = Number(new URLSearchParams(location.search).get('id')) || null;
const stamm = await api.stammdaten();
const [von, bis] = vormonat();
const neuerEntwurf = { patient_id: null, empfaenger_kt_id: null, typ: 'privat', leistung_von: von, leistung_bis: bis, positionen: [] };
let entwurf = neuerEntwurf;
if (id) {
    try {
        entwurf = await api.rechnung(id);
    } catch {
        // Link auf einen gelöschten Entwurf: als neue Rechnung weitermachen statt kaputt stehen zu bleiben
        history.replaceState(null, '', location.pathname);
    }
}

// Versendete Rechnungen sind gesperrt – direkt zur Ansicht
if (entwurf.status && entwurf.status !== 'entwurf') location.replace(`/rechnungen#${entwurf.id}`);

let standard = entwurf.patient_id ? await api.steuerregelFuer(entwurf.patient_id) : null;
const zeilen = entwurf.positionen.map((p) => ({ p }));

// ---------- Kopfdaten ----------

function zeigeTitel() {
    $('titel').textContent = entwurf.id ? 'Entwurf bearbeiten' : 'Neue Rechnung';
    $('loeschen').hidden = !entwurf.id;
}

function zeigeKopf() {
    zeigeTitel();

    // Inaktive nicht zur Auswahl anbieten – außer sie sind in diesem Entwurf schon gewählt
    const patienten = stamm.patienten.filter((p) => p.aktiv || p.id === entwurf.patient_id);
    optionen($('patient'), patienten.map((p) => ({ wert: p.id, text: p.name })), entwurf.patient_id, '– Patient wählen –');

    const kassen = stamm.kostentraeger.filter((k) => k.art !== 'selbstzahler' && (k.aktiv || k.id === entwurf.empfaenger_kt_id));
    optionen($('empfaenger'), kassen.map((k) => ({ wert: k.id, text: k.name })), entwurf.empfaenger_kt_id, 'Patient selbst');

    for (const radio of form.elements.typ) radio.checked = radio.value === entwurf.typ;
    $('von').value = entwurf.leistung_von;
    $('bis').value = entwurf.leistung_bis;
}

$('patient').onchange = async (e) => {
    entwurf.patient_id = Number(e.target.value) || null;
    standard = entwurf.patient_id ? await api.steuerregelFuer(entwurf.patient_id) : null;
    // Vorschlag: zahlt eine Pflegekasse, geht die Rechnung an sie – als E-Rechnung
    const patient = stamm.patienten.find((p) => p.id === entwurf.patient_id);
    const kt = patient && stamm.kostentraeger.find((k) => k.id === patient.kostentraeger_id);
    $('empfaenger').value = kt?.art === 'pflegekasse' ? kt.id : '';
    empfaengerGewaehlt();
    for (const { p } of zeilen) if (!p.manuell) regelSetzen(p, standard?.regel);
    zeichnePositionen();
};

function empfaengerGewaehlt() {
    entwurf.empfaenger_kt_id = Number($('empfaenger').value) || null;
    entwurf.typ = entwurf.empfaenger_kt_id ? 'erechnung' : 'privat';
    for (const radio of form.elements.typ) radio.checked = radio.value === entwurf.typ;
}
$('empfaenger').onchange = empfaengerGewaehlt;

for (const radio of form.elements.typ) radio.onchange = () => { entwurf.typ = radio.value; };
$('von').onchange = (e) => { entwurf.leistung_von = e.target.value; };
$('bis').onchange = (e) => { entwurf.leistung_bis = e.target.value; };

// ---------- Positionen ----------

function regelSetzen(p, regel) {
    p.regel_id = regel?.id ?? null;
    p.steuersatz = regel?.steuersatz ?? 0;
    p.steuerhinweis = regel?.hinweis ?? '';
}

function neueZeile() {
    const p = { text: '', menge: 1, einheit: 'h', einzelpreis_cent: 0, manuell: false };
    regelSetzen(p, standard?.regel);
    zeilen.push({ p });
}

function quelleText(p) {
    if (p.manuell) return 'manuell gewählt';
    if (!standard) return 'erst Patient wählen';
    // Satz stammt aus einer früheren Einstellung (Stammdaten seitdem geändert)
    if (p.regel_id && p.regel_id !== standard.regel?.id) return 'aus früherer Einstellung';
    return standard.quelle;
}

function positionsZeile(z, i) {
    const { p } = z;
    const zeile = vorlage('position-vorlage');
    const feld = (name) => zeile.querySelector(`[name="${name}"]`);
    const quelle = zeile.querySelector('.quelle');

    feld('text').value = p.text;
    feld('text').setAttribute('aria-label', `Leistung ${i + 1}`);
    feld('text').oninput = (e) => { p.text = e.target.value; };

    // Textfelder statt type="number": keine Pfeile, kein Mausrad, Komma funktioniert
    feld('menge').value = Number.isFinite(p.menge) ? ZAHL.format(p.menge) : '';
    feld('menge').oninput = (e) => { p.menge = zahlAusText(e.target.value); neuBerechnen(); };
    feld('menge').onblur = (e) => { if (Number.isFinite(p.menge)) e.target.value = ZAHL.format(p.menge); };

    feld('einheit').value = p.einheit;
    feld('einheit').onchange = (e) => { p.einheit = e.target.value; };

    feld('preis').value = p.einzelpreis_cent ? PREIS.format(p.einzelpreis_cent / 100) : '';
    feld('preis').oninput = (e) => {
        const wert = zahlAusText(e.target.value);
        p.einzelpreis_cent = Number.isFinite(wert) ? Math.round(wert * 100) : NaN;
        neuBerechnen();
    };
    // Beim Verlassen einheitlich anzeigen: „35,5“ → „35,50“
    feld('preis').onblur = (e) => {
        if (Number.isFinite(p.einzelpreis_cent)) e.target.value = PREIS.format(p.einzelpreis_cent / 100);
    };

    // Feld zeigt nur den Satz; Regelname und Herkunft stehen grau darunter und dürfen umbrechen
    const steuerFeld = zeile.querySelector('.steuer-feld');
    const auswahl = feld('regel');
    const zeigeSteuer = () => {
        const regel = stamm.steuerregeln.find((r) => r.id === p.regel_id);
        steuerFeld.textContent = regel ? `${regel.steuersatz} %` : '–';
        quelle.textContent = regel ? `${regel.bezeichnung} · ${quelleText(p)}` : quelleText(p);
        quelle.classList.toggle('manuell', p.manuell);
        steuerFeld.hidden = false;
        auswahl.hidden = true;
    };
    const regeln = stamm.steuerregeln.filter((r) => r.aktiv || r.id === p.regel_id);
    optionen(auswahl, regeln.map((r) => ({ wert: r.id, text: `${r.steuersatz} % · ${r.bezeichnung}` })), p.regel_id,
        p.regel_id ? undefined : '–');
    steuerFeld.onclick = () => {
        steuerFeld.hidden = true;
        auswahl.hidden = false;
        auswahl.focus();
        try {
            auswahl.showPicker(); // klappt die Liste direkt auf, wo der Browser es kann
        } catch {
            // Ältere Browser: Liste ist fokussiert, ein weiterer Klick klappt sie auf
        }
    };
    auswahl.onchange = (e) => {
        regelSetzen(p, stamm.steuerregeln.find((r) => r.id === Number(e.target.value)));
        p.manuell = true;
        zeigeSteuer();
        steuerFeld.focus(); // die Auswahl ist jetzt versteckt – Fokus zurück aufs Feld
        neuBerechnen();
    };
    auswahl.onblur = zeigeSteuer;
    zeigeSteuer();

    const entfernen = zeile.querySelector('.entfernen');
    entfernen.setAttribute('aria-label', `Position ${i + 1} entfernen`);
    entfernen.onclick = () => {
        zeilen.splice(i, 1);
        zeichnePositionen();
        planeSpeichern();
        // Fokus nicht ins Leere: nächste Position, sonst „+ Position“
        ($('positionen').children[i] ?? $('positionen').lastElementChild)?.querySelector('input')?.focus() ?? $('neue-position').focus();
    };
    return zeile;
}

function zeichnePositionen() {
    $('positionen').replaceChildren(...zeilen.map(positionsZeile));
    neuBerechnen();
}

$('neue-position').onclick = () => {
    neueZeile();
    zeichnePositionen();
    planeSpeichern();
    $('positionen').lastElementChild.querySelector('input').focus();
};

// ---------- Summen ----------

// Gerechnet wird nur in api.berechnen() (später im Backend) – das Formular fragt nach
let zeitgeber;
function neuBerechnen() {
    clearTimeout(zeitgeber);
    zeitgeber = setTimeout(async () => {
        const s = await api.berechnen(zeilen.map((z) => z.p).filter((p) => Number.isFinite(p.menge) && Number.isFinite(p.einzelpreis_cent)));
        // Eine Zeile = <div><dt><dd></div> im <dl>: Trennlinien gehen dann über die ganze Breite
        const zeile = (name, wert, klasse) => {
            const div = document.createElement('div');
            const dt = document.createElement('dt');
            const dd = document.createElement('dd');
            dt.textContent = name;
            dd.textContent = wert;
            if (klasse) div.className = klasse;
            div.append(dt, dd);
            return div;
        };
        $('summen').replaceChildren(
            zeile('Netto', euro(s.netto_cent)),
            // Nur Sätze mit Betrag – eine leere neue Position soll keine „0,00 € USt“-Zeile erzeugen
            ...s.gruppen.filter((g) => g.steuersatz > 0 && g.netto_cent !== 0)
                .map((g) => zeile(`zzgl. ${g.steuersatz} % USt`, euro(g.ust_cent))),
            zeile('Gesamt', euro(s.brutto_cent), 'gesamt'),
        );
    }, 200);
}

// ---------- Automatisch speichern ----------

// Kurz nach jeder Änderung wird gespeichert – Verlassen, Neuladen oder Tab schließen verliert nichts.
// Ohne Patient wird nichts gespeichert, sonst entstünde schon beim bloßen Öffnen ein leerer Entwurf.
// Ein Entwurf darf unvollständig sein; vollständig geprüft wird erst bei Drucken und Senden.
let speicherZeitgeber = null;

function zeigeStand(text, ok = false) {
    $('speicherstand').textContent = text;
    $('speicherstand').classList.toggle('ok', ok);
}

function planeSpeichern() {
    if (!entwurf.patient_id) {
        zeigeStand('Wird gespeichert, sobald ein Patient gewählt ist');
        return;
    }
    zeigeStand('Ungespeicherte Änderungen …');
    clearTimeout(speicherZeitgeber);
    speicherZeitgeber = setTimeout(jetztSpeichern, 800);
}

async function jetztSpeichern() {
    clearTimeout(speicherZeitgeber);
    speicherZeitgeber = null;
    entwurf.positionen = zeilen.map((z) => z.p);
    const neu = !entwurf.id;
    entwurf.id = await api.speichern(entwurf);
    if (neu) {
        // Neue Rechnung hat jetzt eine id: in die URL, damit Neuladen den Entwurf wieder öffnet
        history.replaceState(null, '', `?id=${entwurf.id}`);
        zeigeTitel();
    }
    zeigeStand('Gespeichert ✓', true);
    return entwurf.id;
}

form.addEventListener('input', planeSpeichern);
form.addEventListener('change', planeSpeichern);

// Seite wird verlassen, während noch ein Speichern aussteht: sofort ausführen.
// Mit echtem Backend braucht der fetch dafür keepalive: true, sonst bricht ihn der Browser ab.
window.addEventListener('pagehide', () => {
    if (speicherZeitgeber) jetztSpeichern();
});

// ---------- Prüfen (vor Drucken und Senden) ----------

function pruefen() {
    const meldungen = [];
    if (!entwurf.patient_id) meldungen.push('Bitte einen Patienten wählen.');
    if (!entwurf.leistung_von || !entwurf.leistung_bis) meldungen.push('Bitte den Leistungszeitraum angeben.');
    else if (entwurf.leistung_von > entwurf.leistung_bis) meldungen.push('Der Leistungszeitraum endet vor seinem Beginn.');
    if (!zeilen.length) meldungen.push('Bitte mindestens eine Position anlegen.');
    zeilen.forEach(({ p }, i) => {
        if (!p.text.trim()) meldungen.push(`Position ${i + 1}: Leistung fehlt.`);
        if (!Number.isFinite(p.menge)) meldungen.push(`Position ${i + 1}: Menge fehlt oder ist keine Zahl.`);
        else if (p.menge <= 0) meldungen.push(`Position ${i + 1}: Menge muss größer als 0 sein (Gutschriften laufen über Storno).`);
        if (!Number.isFinite(p.einzelpreis_cent)) meldungen.push(`Position ${i + 1}: Preis fehlt oder ist keine Zahl (z. B. 35,50).`);
        else if (p.einzelpreis_cent <= 0) meldungen.push(`Position ${i + 1}: Preis muss größer als 0 sein.`);
        // Ohne Patient gibt es noch keine Steuer – dafür reicht die Meldung oben
        if (!p.regel_id && entwurf.patient_id) meldungen.push(`Position ${i + 1}: Steuer wählen.`);
    });
    zeigeFehler(meldungen);
    return meldungen.length === 0;
}

function zeigeFehler(meldungen) {
    $('fehler').replaceChildren(...meldungen.map((m) => {
        const li = document.createElement('li');
        li.textContent = m;
        return li;
    }));
    if (meldungen.length) $('fehler').scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// Prüft vollständig und speichert sofort. Liefert die id oder null.
async function speichern() {
    if (!pruefen()) return null;
    return jetztSpeichern();
}

// Enter in einem Feld soll nichts abschicken – gespeichert wird ohnehin automatisch
form.onsubmit = (e) => e.preventDefault();

$('drucken').onclick = async () => {
    const gespeichert = await speichern();
    // Gedruckt wird das Blatt in der Ansicht, nicht dieses Formular
    if (gespeichert) location.href = `/rechnungen?drucken#${gespeichert}`;
};

$('senden').onclick = async () => {
    const gespeichert = await speichern();
    if (!gespeichert) return;
    const empfaenger = api.empfaengerVon(entwurf, stamm);
    if (!empfaenger.email) {
        zeigeFehler([`${empfaenger.name} hat keine E-Mail-Adresse. Bitte in den Stammdaten nachtragen.`]);
        return;
    }
    const summe = await api.berechnen(entwurf.positionen);
    const nummer = await api.naechsteNummer();
    const eingabe = await bestaetigen({
        titel: 'Rechnung wirklich senden?',
        zusammenfassung: [
            ['An', `${empfaenger.name} (${empfaenger.email})`],
            ['Betrag', euro(summe.brutto_cent)],
            ['Format', entwurf.typ === 'erechnung' ? 'E-Rechnung (XRechnung-XML)' : 'PDF per E-Mail'],
            ['Nummer', nummer],
        ],
        warnung: 'Nach dem Senden kann die Rechnung nicht mehr geändert werden.',
        erwartet: nummer,
        knopf: 'Senden',
    });
    if (!eingabe) return;
    try {
        await api.senden(gespeichert, eingabe);
    } catch (fehler) {
        zeigeFehler([fehler.message]);
        return;
    }
    location.href = `/rechnungen#${gespeichert}`;
};

$('loeschen').onclick = async () => {
    if (!confirm('Diesen Entwurf endgültig löschen?')) return;
    // Ausstehendes Speichern verwerfen, sonst legt pagehide den Entwurf wieder an
    clearTimeout(speicherZeitgeber);
    speicherZeitgeber = null;
    await api.loeschen(entwurf.id);
    location.href = '/rechnungen';
};

// ---------- Start ----------

const bekannte = (await api.rechnungen()).flatMap((r) => r.positionen.map((p) => p.text));
$('leistungen').replaceChildren(...[...new Set([...STANDARD_LEISTUNGEN, ...bekannte])].map((t) => new Option(t)));

zeigeKopf();
if (!zeilen.length) neueZeile();
zeichnePositionen();
