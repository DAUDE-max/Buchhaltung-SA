import * as api from '../assets/js/api.js';
import { datum } from '../assets/js/format.js';
import { oeffneDialog, werteSetzen, werteLesen } from './stammdialog.js';

const dialog = document.getElementById('einstellungen-dialog');

// Absender, nächste Rechnungsnummer und Voranmeldungszeitraum in einem Dialog.
// Es gibt genau einen Satz Einstellungen: kein Anlegen, kein Deaktivieren.
export async function oeffnen(stamm, fertig) {
    const kreis = await api.nummernkreis();
    const kleinste = Number(kreis.kleinste.slice(5));

    oeffneDialog(dialog, {
        fuellen(form) {
            werteSetzen(form, { ...stamm.absender, ...stamm.einstellungen, naechste: kreis.naechste, begruendung: '' });
            form.querySelector('[data-feld="letzte"]').textContent = kreis.letzte ?? 'noch keine in diesem Jahr';

            // Begründung nur zeigen und verlangen, wenn die neue Nummer eine Lücke lässt
            const begruendung = form.querySelector('.begruendung');
            const pruefeLuecke = () => {
                const wert = form.elements.naechste.value;
                // Nur bei gültiger Nummer im aktuellen Jahr nach einer Begründung fragen – Rest lehnt die API ab
                const imJahr = wert.slice(0, 5) === kreis.kleinste.slice(0, 5);
                const luecke = imJahr && Number(wert.slice(5)) > kleinste && wert !== kreis.naechste;
                begruendung.hidden = !luecke;
                form.elements.begruendung.required = luecke;
            };
            form.elements.naechste.oninput = pruefeLuecke;
            pruefeLuecke();

            const protokoll = form.querySelector('.protokoll');
            protokoll.hidden = kreis.protokoll.length === 0;
            protokoll.querySelector('ul').replaceChildren(...kreis.protokoll.toReversed().map((e) => {
                const li = document.createElement('li');
                li.textContent = `${datum(e.datum)}: ${e.alt} → ${e.neu}${e.begruendung ? ` (${e.begruendung})` : ''}`;
                return li;
            }));
        },
        lesen: werteLesen,
        async speichern({ naechste, begruendung, voranmeldung, versteuerung, ...absender }) {
            // Nummer zuerst: Lehnt die API sie ab, bleibt auch der Rest ungespeichert
            if (naechste !== kreis.naechste) await api.nummerSetzen(naechste, begruendung);
            await api.absenderSpeichern(absender);
            await api.einstellungenSpeichern({ voranmeldung, versteuerung });
        },
        fertig,
    });
}
