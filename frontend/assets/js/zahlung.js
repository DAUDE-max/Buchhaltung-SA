// Ein-Klick „Bezahlt?“ / „Erstattet?“ in Liste, Übersicht und Ansicht: erfasst den Vorschlag der API
// (ganzer Rest, heute, Kasse oder Kunde) ohne Rückfrage. Danach 10 Sekunden „Rückgängig“ –
// das löscht genau diese eine Zahlung, nicht etwa frühere Teilzahlungen.
import * as api from './api.js';
import { euro } from './format.js';
import { hinweis } from './hinweis.js';

// Kurzer Text für Hinweise und Listen: „von der Kasse“, „an den Kunden“ …
export function zahlerText(von, erstattung) {
    const wer = von === 'kasse' ? 'die Kasse' : 'den Kunden';
    if (erstattung) return `an ${wer}`;
    return von === 'kasse' ? 'von der Kasse' : 'vom Kunden';
}

// Wie die Zeile in Liste und Übersicht den Zahlungsstand zeigt: „Rest 38,50 € · beim Kunden“
export function restText(r) {
    if (r.bezahlt_cent === 0) return null; // noch nichts gezahlt: einfach „offen“
    const teile = [`Rest ${euro(Math.abs(r.rest_cent))}`];
    if (r.aufforderungen.length) teile.push('beim Kunden');
    return teile.join(' · ');
}

// nachher(): neu zeichnen. Wirft die Fehlermeldung der API weiter.
export async function vorschlagErfassen(r, nachher, nachRueckgaengig = nachher) {
    const vorschlag = api.zahlungsVorschlag(r);
    const { id } = await api.zahlungErfassen(r.id, vorschlag);
    await nachher();
    const erstattung = vorschlag.betrag_cent < 0;
    const was = erstattung ? 'Erstattung' : 'Zahlung';
    hinweis(`${r.nummer}: ${was} ${euro(Math.abs(vorschlag.betrag_cent))} ${zahlerText(vorschlag.von, erstattung)} erfasst`, async () => {
        await api.zahlungLoeschen(r.id, id);
        await nachRueckgaengig();
    });
}
