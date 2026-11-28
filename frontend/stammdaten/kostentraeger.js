import * as api from '../assets/js/api.js';
import { optionen } from '../assets/js/format.js';
import { oeffneDialog, werteSetzen, werteLesen } from './stammdialog.js';

const dialog = document.getElementById('kostentraeger-dialog');

export function oeffnen(kt, stamm, fertig) {
    oeffneDialog(dialog, {
        titel: kt ? 'Kostenträger bearbeiten' : 'Neuer Kostenträger',
        eintrag: kt,
        fuellen(form) {
            const regeln = stamm.steuerregeln.filter((r) => r.aktiv || r.id === kt?.steuerregel_id);
            optionen(form.elements.steuerregel_id, regeln.map((r) => ({ wert: r.id, text: r.bezeichnung })), kt?.steuerregel_id, '– wählen –');
            werteSetzen(form, kt ?? { art: 'pflegekasse' });
        },
        lesen(form) {
            const w = werteLesen(form);
            return { ...w, id: kt?.id, steuerregel_id: Number(w.steuerregel_id) };
        },
        speichern: (daten) => api.stammSpeichern('kostentraeger', daten),
        aktivSetzen: (aktiv) => api.stammAktivSetzen('kostentraeger', kt.id, aktiv),
        fertig,
    });
}
