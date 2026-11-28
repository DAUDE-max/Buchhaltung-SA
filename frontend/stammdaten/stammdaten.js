// Stammdaten: Reiter über den Hash (/stammdaten#kostentraeger), je Reiter eine Liste,
// Bearbeiten und Anlegen in Dialogen. Einstellungen öffnet direkt seinen Dialog.
import * as api from '../assets/js/api.js';
import { ART, fuelle } from '../assets/js/format.js';
import * as patient from './patient.js';
import * as kostentraeger from './kostentraeger.js';
import * as steuerregel from './steuerregel.js';
import * as einstellungen from './einstellungen.js';

const REITER = ['patienten', 'kostentraeger', 'steuerregeln'];
let stamm;

const regelName = (id) => stamm.steuerregeln.find((r) => r.id === id)?.bezeichnung ?? '';
const ktName = (id) => stamm.kostentraeger.find((k) => k.id === id)?.name ?? '';

// Je Reiter: welche Liste, wonach gesucht wird, wie eine Zeile aussieht, welcher Dialog
const BEREICHE = {
    patienten: {
        eintraege: () => stamm.patienten,
        suchtext: (p) => `${p.name} ${p.email} ${p.versichertennr}`,
        werte: (p) => ({
            name: p.name,
            kostentraeger: ktName(p.kostentraeger_id),
            steuerregel: p.steuerregel_id ? `${regelName(p.steuerregel_id)} (abweichend)` : 'vom Kostenträger',
            email: p.email || 'fehlt',
        }),
        markiere: (zeile, p) => {
            zeile.querySelector('[data-feld="steuerregel"]').classList.toggle('leise', !p.steuerregel_id);
            zeile.querySelector('[data-feld="email"]').classList.toggle('fehlt', !p.email);
        },
        oeffnen: (p) => patient.oeffnen(p, stamm, neuLaden),
    },
    kostentraeger: {
        eintraege: () => stamm.kostentraeger,
        suchtext: (k) => `${k.name} ${k.ik_nummer} ${k.email}`,
        werte: (k) => ({ name: k.name, art: ART[k.art], ik_nummer: k.ik_nummer, steuerregel: regelName(k.steuerregel_id), email: k.email }),
        oeffnen: (k) => kostentraeger.oeffnen(k, stamm, neuLaden),
    },
    steuerregeln: {
        eintraege: () => stamm.steuerregeln,
        suchtext: (r) => `${r.bezeichnung} ${r.hinweis}`,
        werte: (r) => ({ bezeichnung: r.bezeichnung, satz: `${r.steuersatz} %`, hinweis: r.hinweis }),
        oeffnen: (r) => steuerregel.oeffnen(r, stamm, neuLaden),
    },
};

function aktiverReiter() {
    const name = location.hash.slice(1);
    return REITER.includes(name) ? name : 'patienten';
}

function zeichne() {
    const name = aktiverReiter();
    const bereich = BEREICHE[name];
    for (const a of document.querySelectorAll('.reiter a')) {
        if (a.hash === `#${name}`) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
    }
    for (const n of REITER) document.getElementById(n).hidden = n !== name;

    const abschnitt = document.getElementById(name);
    const begriff = abschnitt.querySelector('.suche')?.value.trim().toLowerCase() ?? '';
    const inaktive = abschnitt.querySelector('.inaktive').getAttribute('aria-pressed') === 'true';
    const liste = bereich.eintraege()
        .filter((e) => inaktive || e.aktiv)
        .filter((e) => !begriff || bereich.suchtext(e).toLowerCase().includes(begriff))
        .sort((a, b) => (b.aktiv - a.aktiv) || String(a.name ?? a.bezeichnung).localeCompare(b.name ?? b.bezeichnung, 'de'));

    const vorlage = abschnitt.querySelector('template.zeile');
    abschnitt.querySelector('tbody').replaceChildren(...liste.map((eintrag) => {
        const zeile = fuelle(vorlage.content.firstElementChild.cloneNode(true), {
            ...bereich.werte(eintrag),
            status: eintrag.aktiv ? '' : 'Inaktiv',
        });
        zeile.classList.toggle('inaktiv', !eintrag.aktiv);
        zeile.querySelector('.badge').hidden = eintrag.aktiv;
        bereich.markiere?.(zeile, eintrag);
        zeile.dataset.id = eintrag.id;
        const knopf = zeile.querySelector('.zeilen-knopf');
        knopf.setAttribute('aria-label', `${eintrag.name ?? eintrag.bezeichnung} bearbeiten`);
        // Enter auf dem Knopf: erst beim Loslassen öffnen (keyup → click). Beim Drücken würde dasselbe
        // Enter sonst das Formular im gerade geöffneten Dialog sofort abschicken.
        knopf.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };
        knopf.onkeyup = (e) => { if (e.key === 'Enter') knopf.click(); };
        zeile.onclick = () => bereich.oeffnen(eintrag);
        return zeile;
    }));
    document.querySelector('.leer').hidden = liste.length > 0;
}

// Nach dem Speichern neu zeichnen und den Fokus auf dieselbe Zeile zurücksetzen
// (die alte Zeile ist ersetzt – sonst fiele der Fokus auf <body>)
async function neuLaden() {
    const fokusId = document.activeElement?.closest?.('tr')?.dataset.id;
    stamm = await api.stammdaten();
    zeichne();
    if (fokusId) document.querySelector(`section:not([hidden]) tr[data-id="${fokusId}"] .zeilen-knopf`)?.focus();
}

for (const name of REITER) {
    const abschnitt = document.getElementById(name);
    abschnitt.querySelector('.suche')?.addEventListener('input', zeichne);
    abschnitt.querySelector('.inaktive').onclick = (e) => {
        const an = e.currentTarget.getAttribute('aria-pressed') !== 'true';
        e.currentTarget.setAttribute('aria-pressed', String(an));
        zeichne();
    };
    abschnitt.querySelector('.neu').onclick = () => BEREICHE[name].oeffnen(null);
}
document.getElementById('einstellungen-knopf').onclick = () => einstellungen.oeffnen(stamm, neuLaden);
window.addEventListener('hashchange', zeichne);

await neuLaden();
