import * as api from '../assets/js/api.js';
import { optionen } from '../assets/js/format.js';
import { oeffneDialog, werteSetzen, werteLesen } from './stammdialog.js';

const dialog = document.getElementById('patient-dialog');

export function oeffnen(patient, stamm, fertig) {
    oeffneDialog(dialog, {
        titel: patient ? 'Patient bearbeiten' : 'Neuer Patient',
        eintrag: patient,
        fuellen(form) {
            const kts = stamm.kostentraeger.filter((k) => k.aktiv || k.id === patient?.kostentraeger_id);
            optionen(form.elements.kostentraeger_id, kts.map((k) => ({ wert: k.id, text: k.name })), patient?.kostentraeger_id, '– wählen –');
            // Leer = Regel des Kostenträgers gilt (Kaskade), sonst abweichende Regel nur für diesen Patienten
            const regeln = stamm.steuerregeln.filter((r) => r.aktiv || r.id === patient?.steuerregel_id);
            optionen(form.elements.steuerregel_id, regeln.map((r) => ({ wert: r.id, text: r.bezeichnung })), patient?.steuerregel_id, 'Wie Kostenträger');
            werteSetzen(form, patient);
        },
        lesen(form) {
            const w = werteLesen(form);
            return {
                ...w,
                id: patient?.id,
                kostentraeger_id: Number(w.kostentraeger_id),
                steuerregel_id: w.steuerregel_id ? Number(w.steuerregel_id) : null,
            };
        },
        speichern: (daten) => api.stammSpeichern('patient', daten),
        aktivSetzen: (aktiv) => api.stammAktivSetzen('patient', patient.id, aktiv),
        fertig,
    });
}
