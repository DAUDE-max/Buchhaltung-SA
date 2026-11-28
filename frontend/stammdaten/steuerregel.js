import * as api from '../assets/js/api.js';
import { oeffneDialog, werteSetzen, werteLesen } from './stammdialog.js';

const dialog = document.getElementById('steuerregel-dialog');

export function oeffnen(regel, stamm, fertig) {
    oeffneDialog(dialog, {
        titel: regel ? 'Steuerregel bearbeiten' : 'Neue Steuerregel',
        eintrag: regel,
        fuellen(form) {
            werteSetzen(form, regel ?? { steuersatz: 19 });
        },
        lesen(form) {
            const w = werteLesen(form);
            return { ...w, id: regel?.id, steuersatz: Number(w.steuersatz) };
        },
        speichern: (daten) => api.stammSpeichern('steuerregel', daten),
        aktivSetzen: (aktiv) => api.stammAktivSetzen('steuerregel', regel.id, aktiv),
        fertig,
    });
}
