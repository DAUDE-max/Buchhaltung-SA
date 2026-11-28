// USt-Auswertung. Der Zeitraum steht in der URL (?zeitraum=2026-Q4), damit Neuladen und Links funktionieren.
import * as api from '../assets/js/api.js';
import { euro, vorlage, fuelle } from '../assets/js/format.js';

const auswahl = document.getElementById('zeitraum');

function artVon(zeitraum) {
    if (zeitraum.includes('Q')) return 'quartal';
    return zeitraum.includes('-') ? 'monat' : 'jahr';
}

// Die letzten Zeiträume der gewählten Art, neueste zuerst
function zeitraeume(art) {
    const heute = new Date();
    const jahr = heute.getFullYear();
    if (art === 'jahr') return [0, 1, 2].map((i) => ({ wert: `${jahr - i}`, text: `${jahr - i}` }));
    if (art === 'quartal') {
        const aktuell = jahr * 4 + Math.floor(heute.getMonth() / 3);
        return Array.from({ length: 8 }, (_, i) => {
            const q = aktuell - i;
            const wert = `${Math.floor(q / 4)}-Q${(q % 4) + 1}`;
            return { wert, text: `Q${(q % 4) + 1}/${Math.floor(q / 4)}` };
        });
    }
    const aktuell = jahr * 12 + heute.getMonth();
    return Array.from({ length: 12 }, (_, i) => {
        const m = aktuell - i;
        const monat = String((m % 12) + 1).padStart(2, '0');
        return { wert: `${Math.floor(m / 12)}-${monat}`, text: `${monat}/${Math.floor(m / 12)}` };
    });
}

async function zeige(zeitraum) {
    const art = artVon(zeitraum);
    for (const chip of document.querySelectorAll('[data-art]')) chip.setAttribute('aria-pressed', String(chip.dataset.art === art));
    const liste = zeitraeume(art);
    // Per Link ein Zeitraum, der nicht in der Liste steht (z. B. 2023-Q1): mit aufnehmen, damit Auswahl und Tabelle übereinstimmen
    if (!liste.some((z) => z.wert === zeitraum)) liste.push({ wert: zeitraum, text: zeitraum.replace(/^(\d{4})-(.+)$/, '$2/$1') });
    auswahl.replaceChildren(...liste.map(({ wert, text }) => new Option(text, wert, false, wert === zeitraum)));
    history.replaceState(null, '', `?zeitraum=${zeitraum}`);

    const daten = await api.ust(zeitraum);
    document.querySelector('.ust tbody').replaceChildren(...daten.zeilen.map((z) => {
        const zeile = fuelle(vorlage('zeile-vorlage'), {
            bezeichnung: z.storno ? `Stornos · ${z.bezeichnung}` : z.bezeichnung,
            zusatz: [`${z.steuersatz} %`, z.hinweis].filter(Boolean).join(', '),
            rechnungen: z.rechnungen,
            netto: euro(z.netto_cent),
            ust: euro(z.ust_cent),
        });
        zeile.classList.toggle('storno', z.storno);
        return zeile;
    }));
    document.getElementById('summe-netto').textContent = euro(daten.netto_cent);
    document.getElementById('summe-ust').textContent = euro(daten.ust_cent);
    document.getElementById('leer').hidden = daten.zeilen.length > 0;
    document.getElementById('grundlage').textContent = (daten.versteuerung === 'ist'
        ? 'Ist-Versteuerung: Es zählen Rechnungen, deren Geld im Zeitraum eingegangen ist (Stornos: die Erstattung).'
        : 'Soll-Versteuerung: Es zählen Rechnungen mit Rechnungsdatum im Zeitraum.')
        + ' Entwürfe zählen nicht. Vorsteuer aus Ausgaben ist nicht enthalten – die Zahllast der Voranmeldung kann deshalb niedriger sein.';
}

for (const chip of document.querySelectorAll('[data-art]')) {
    chip.onclick = () => {
        // Klick auf die schon gewählte Art lässt den Zeitraum stehen
        if (chip.getAttribute('aria-pressed') === 'true') return;
        zeige(zeitraeume(chip.dataset.art)[0].wert);
    };
}
auswahl.onchange = () => zeige(auswahl.value);
// Das Formular dient nur ohne JS als Rückfall; mit JS übernimmt onchange
document.querySelector('.zeitraum').onsubmit = (e) => e.preventDefault();

// Ohne (gültigen) Zeitraum in der URL: aktueller Zeitraum in der Art der Voranmeldung (monatlich/quartalsweise)
const ausUrl = new URLSearchParams(location.search).get('zeitraum');
const { einstellungen } = await api.stammdaten();
await zeige(ausUrl && api.GUELTIGER_ZEITRAUM.test(ausUrl)
    ? ausUrl
    : zeitraeume(einstellungen.voranmeldung === 'monat' ? 'monat' : 'quartal')[0].wert);
