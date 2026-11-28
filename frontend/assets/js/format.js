// Gemeinsame Helfer für alle Seiten: Formatierung und Befüllen von <template>s

const EURO = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const ZAHL = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

export const euro = (cent) => EURO.format(cent / 100);
export const zahl = (wert) => ZAHL.format(wert);

export function datum(iso) {
    if (!iso) return '';
    const [jahr, monat, tag] = iso.split('-');
    return `${tag}.${monat}.${jahr}`;
}

export const TYP = { erechnung: 'E-Rechnung', privat: 'Privat' };
export const STATUS = { entwurf: 'Entwurf', gesendet: 'Gesendet', storniert: 'Storniert' };
export const ART = { pflegekasse: 'Pflegekasse', selbstzahler: 'Selbstzahler', sonstige: 'Sonstige' };

// Klont das erste Element eines <template id="…">
export function vorlage(id) {
    return document.getElementById(id).content.firstElementChild.cloneNode(true);
}

// Schreibt Texte in alle [data-feld="…"] innerhalb von wurzel.
// Immer textContent, nie innerHTML: Namen aus der DB werden so nie als HTML ausgeführt.
export function fuelle(wurzel, werte) {
    for (const [feld, wert] of Object.entries(werte)) {
        for (const knoten of wurzel.querySelectorAll(`[data-feld="${feld}"]`)) {
            knoten.textContent = wert ?? '';
        }
    }
    return wurzel;
}

// <option>s für ein <select> aus einer Liste erzeugen
export function optionen(select, eintraege, gewaehlt, leer) {
    const liste = eintraege.map(({ wert, text }) => new Option(text, wert, false, String(wert) === String(gewaehlt)));
    if (leer !== undefined) liste.unshift(new Option(leer, '', false, gewaehlt == null || gewaehlt === ''));
    select.replaceChildren(...liste);
}
