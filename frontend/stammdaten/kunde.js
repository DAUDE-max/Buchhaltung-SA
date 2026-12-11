import * as api from '../assets/js/api.js';
import { optionen } from '../assets/js/format.js';
import { oeffneDialog, werteSetzen, werteLesen } from './stammdialog.js';

const dialog = document.getElementById('kunde-dialog');

export function oeffnen(kunde, stamm, fertig) {
    oeffneDialog(dialog, {
        titel: kunde ? 'Kunde bearbeiten' : 'Neuer Kunde',
        eintrag: kunde,
        fuellen(form) {
            const kts = stamm.kostentraeger.filter((k) => k.aktiv || k.id === kunde?.kostentraeger_id);
            optionen(form.elements.kostentraeger_id, kts.map((k) => ({ wert: k.id, text: k.name })), kunde?.kostentraeger_id, '– wählen –');
            // Leer = Regel des Kostenträgers gilt (Kaskade), sonst abweichende Regel nur für diesen Kunden
            const regeln = stamm.steuerregeln.filter((r) => r.aktiv || r.id === kunde?.steuerregel_id);
            optionen(form.elements.steuerregel_id, regeln.map((r) => ({ wert: r.id, text: r.bezeichnung })), kunde?.steuerregel_id, 'Wie Kostenträger');
            werteSetzen(form, kunde);
        },
        lesen(form) {
            const w = werteLesen(form);
            return {
                ...w,
                id: kunde?.id,
                kostentraeger_id: Number(w.kostentraeger_id),
                steuerregel_id: w.steuerregel_id ? Number(w.steuerregel_id) : null,
            };
        },
        speichern: (daten) => api.stammSpeichern('kunde', daten),
        aktivSetzen: (aktiv) => api.stammAktivSetzen('kunde', kunde.id, aktiv),
        fertig,
    });
}
