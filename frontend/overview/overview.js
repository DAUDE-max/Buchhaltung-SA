// Übersicht: offene Entwürfe, offene Rechnungen und Umsatzsteuer im laufenden Voranmeldungszeitraum.
// Einzige Aktion hier ist „Bezahlt?“ – alles andere führt in seinen Bereich.
import * as api from '../assets/js/api.js';
import { euro, datum, vorlage, fuelle } from '../assets/js/format.js';
import { hinweis } from '../assets/js/hinweis.js';

const name = (r) => (r.empfaenger === r.patient ? r.patient : `${r.empfaenger} · ${r.patient}`);

async function zeichne() {
    const daten = await api.uebersicht();
    zeigeEntwuerfe(daten);
    zeigeOffene(daten);
    zeigeUst(daten);
}

function zeigeEntwuerfe({ entwuerfe }) {
    document.getElementById('entwuerfe').replaceChildren(...entwuerfe.map((r) => {
        const eintrag = fuelle(vorlage('entwurf-vorlage'), { name: name(r), datum: datum(r.datum), betrag: euro(r.brutto_cent) });
        eintrag.querySelector('a').href = `/rechnungen#${r.id}`;
        return eintrag;
    }));
    document.getElementById('keine-entwuerfe').hidden = entwuerfe.length > 0;
}

// Ein Klick auf „Bezahlt?“ markiert als bezahlt, 10 Sekunden lang rückgängig.
// Offene Erstattungen (Storno einer bezahlten Rechnung) stehen mit in der Liste, zählen aber nicht zur Summe:
// Die Summe ist das Geld, das noch hereinkommt.
function zeigeOffene({ offene }) {
    const forderungen = offene.filter((r) => r.brutto_cent > 0);
    const erstattungen = offene.filter((r) => r.brutto_cent < 0);
    const ueberfaellig = forderungen.filter((r) => r.ueberfaellig).length;
    const teile = [];
    if (forderungen.length) teile.push(`${forderungen.length} Rechnung${forderungen.length > 1 ? 'en' : ''} offen`);
    if (ueberfaellig) teile.push(`davon ${ueberfaellig} seit über 14 Tagen`);
    if (erstattungen.length) teile.push(`${erstattungen.length} Erstattung${erstattungen.length > 1 ? 'en' : ''} offen`);

    document.getElementById('offen-summe').textContent = euro(forderungen.reduce((s, r) => s + r.brutto_cent, 0));
    document.getElementById('offen-info').textContent = teile.length ? teile.join(', ') : 'Alles bezahlt.';
    document.getElementById('offene').replaceChildren(...offene.map((r) => {
        const erstattung = r.brutto_cent < 0;
        const eintrag = fuelle(vorlage('offen-vorlage'), {
            name: erstattung ? `Erstattung an ${name(r)}` : name(r),
            datum: datum(r.datum),
            betrag: euro(r.brutto_cent),
        });
        eintrag.classList.toggle('ueberfaellig', r.ueberfaellig && !erstattung);
        eintrag.querySelector('a').href = `/rechnungen#${r.id}`;
        const knopf = eintrag.querySelector('button');
        knopf.textContent = erstattung ? 'Erstattet?' : 'Bezahlt?';
        knopf.title = erstattung ? 'Als erstattet markieren' : 'Als bezahlt markieren';
        knopf.onclick = async () => {
            if (knopf.disabled) return; // Doppelklick
            knopf.disabled = true;
            try {
                await api.bezahltSetzen(r.id, true);
            } catch {
                knopf.disabled = false;
                return;
            }
            await zeichne();
            hinweis(`${r.nummer} als ${erstattung ? 'erstattet' : 'bezahlt'} markiert`, async () => {
                await api.bezahltSetzen(r.id, false);
                await zeichne();
            });
        };
        return eintrag;
    }));
}

function zeigeUst({ ust, frist }) {
    // "2026-Q4" → "Q4/2026", "2026-11" → "11/2026"
    const [jahr, teil] = ust.zeitraum.split('-');
    document.getElementById('ust-titel').textContent = `Umsatzsteuer ${teil}/${jahr}`;
    document.getElementById('ust-betrag').textContent = euro(ust.ust_cent);
    document.getElementById('ust-details').href = `/auswertung?zeitraum=${ust.zeitraum}`;
    document.getElementById('ust-frist').textContent = `bis ${datum(frist)} (für ${teil}/${jahr})`;
    document.getElementById('ust-info').textContent = ust.versteuerung === 'ist'
        ? 'aus bezahlten Rechnungen (Ist-Versteuerung) · Stand heute'
        : 'aus versendeten Rechnungen (Soll-Versteuerung) · Stand heute';
}

await zeichne();
