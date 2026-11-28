// Gemeinsamer Ablauf der vier Stammdaten-Dialoge: Felder füllen, prüfen, speichern, (de)aktivieren.
// Was je Typ anders ist (Auswahllisten, Zahlen umwandeln), regeln patient.js, kostentraeger.js usw.

// Alle Felder mit name="…" aus dem Eintrag füllen
export function werteSetzen(form, eintrag) {
    for (const feld of form.elements) {
        if (feld.name) feld.value = eintrag?.[feld.name] ?? '';
    }
}

// Alle Felder mit name="…" als Texte auslesen
export function werteLesen(form) {
    const werte = {};
    for (const feld of form.elements) {
        if (feld.name) werte[feld.name] = feld.value.trim();
    }
    return werte;
}

// optionen: { titel, eintrag, fuellen(form), lesen(form) → daten, speichern(daten), aktivSetzen(aktiv), fertig() }
export function oeffneDialog(dialog, { titel, eintrag, fuellen, lesen, speichern, aktivSetzen, fertig }) {
    const form = dialog.querySelector('form');
    const fehler = form.querySelector('.fehler');
    const titelFeld = form.querySelector('[data-feld="titel"]');
    if (titelFeld) titelFeld.textContent = titel;
    fehler.hidden = true;
    fuellen(form);

    // Nur bestehende Einträge können (de)aktiviert werden; gelöscht wird nie
    const aktivKnopf = form.querySelector('[data-rolle="aktiv"]');
    if (aktivKnopf) {
        aktivKnopf.hidden = !eintrag?.id;
        if (eintrag?.id) {
            aktivKnopf.textContent = eintrag.aktiv ? 'Deaktivieren' : 'Wieder aktivieren';
            aktivKnopf.classList.toggle('reaktivieren', !eintrag.aktiv);
            aktivKnopf.title = eintrag.aktiv ? 'Verschwindet aus der Auswahl für neue Rechnungen. Bestehende bleiben unverändert.' : '';
            aktivKnopf.onclick = async () => {
                await aktivSetzen(!eintrag.aktiv);
                dialog.close();
                fertig();
            };
        }
    }

    form.querySelector('[data-rolle="abbrechen"]').onclick = () => dialog.close();

    // Enter springt ins nächste Feld, im letzten Feld wird gespeichert.
    // Mehrzeilige Felder (Anschrift): Umschalt+Enter macht eine neue Zeile.
    form.onkeydown = (e) => {
        if (e.key !== 'Enter' || e.target.tagName === 'BUTTON') return;
        if (e.target.tagName === 'TEXTAREA' && e.shiftKey) return;
        e.preventDefault();
        const felder = [...form.querySelectorAll('input, select, textarea')]
            .filter((f) => !f.disabled && !f.closest('[hidden]') && f.type !== 'hidden');
        const naechstes = felder[felder.indexOf(e.target) + 1];
        if (naechstes) naechstes.focus();
        else form.requestSubmit();
    };
    form.onsubmit = async (e) => {
        e.preventDefault();
        // Erst trimmen, dann prüfen: Sonst gilt ein Name aus Leerzeichen als ausgefüllt und wird leer gespeichert
        for (const feld of form.elements) {
            if ((feld.type === 'text' || feld.type === 'email' || feld.tagName === 'TEXTAREA') && feld.value !== feld.value.trim()) {
                feld.value = feld.value.trim();
            }
        }
        if (!form.reportValidity()) return;
        try {
            await speichern(lesen(form));
        } catch (fehlerObjekt) {
            fehler.textContent = fehlerObjekt.message;
            fehler.hidden = false;
            return;
        }
        dialog.close();
        fertig();
    };

    dialog.showModal();
    form.querySelector('input, select, textarea').focus();
}
