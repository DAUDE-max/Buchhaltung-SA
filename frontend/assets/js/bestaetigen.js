// Bestätigen wie „Repository löschen“ auf GitHub: Der Knopf wird erst aktiv,
// wenn die erwartete Nummer exakt eingetippt ist.
// Nutzt das <dialog id="bestaetigen"> der jeweiligen Seite. Liefert die Eingabe oder null.
// Ohne erwartet: einfache Rückfrage ohne Abtippen (z. B. Zahlungsaufforderung) – liefert dann true oder null.

// Antwort der gerade offenen Bestätigung. Beantwortet wird sofort bei Abbrechen, Esc oder Bestätigen –
// NICHT erst im close-Ereignis: das kommt verzögert und gehört nach schnellem Abbrechen + neu Öffnen
// womöglich schon zum vorigen Dialog. Ein Aufrufer, der nie eine Antwort bekommt, bliebe hängen.
let antworten = null;

function beantworte(wert) {
    const fertig = antworten;
    antworten = null;
    fertig?.(wert);
}

export function bestaetigen({ titel, zusammenfassung, warnung, erwartet, knopf, gefahr = false }) {
    const dialog = document.getElementById('bestaetigen');
    const form = dialog.querySelector('form');
    const eingabe = form.elements.bestaetigung;
    const ok = form.querySelector('[data-rolle="ok"]');

    beantworte(null); // eine noch offene frühere Bestätigung gilt als abgebrochen

    form.querySelector('[data-feld="titel"]').textContent = titel;
    form.querySelector('[data-feld="nummer"]').textContent = erwartet ?? '';
    eingabe.closest('label').hidden = !erwartet;
    const hinweis = form.querySelector('[data-feld="warnung"]');
    hinweis.textContent = warnung;
    hinweis.classList.toggle('gefahr', gefahr);
    form.querySelector('.zusammenfassung').replaceChildren(...zusammenfassung.flatMap(([name, wert]) => {
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = name;
        dd.textContent = wert;
        return [dt, dd];
    }));
    ok.textContent = knopf;
    ok.className = gefahr ? 'knopf gefahr primaer' : 'knopf primaer';
    ok.disabled = Boolean(erwartet);
    eingabe.value = '';

    // on…-Eigenschaften statt addEventListener: werden bei jedem Öffnen ersetzt statt gestapelt
    eingabe.oninput = () => {
        ok.disabled = eingabe.value.trim() !== erwartet;
    };
    form.querySelector('[data-rolle="abbrechen"]').onclick = () => {
        beantworte(null);
        dialog.close();
    };
    dialog.oncancel = () => beantworte(null); // Esc
    form.onsubmit = () => {
        const wert = eingabe.value.trim();
        if (!erwartet) beantworte(true);
        else beantworte(wert === erwartet ? wert : null); // method="dialog" schließt danach selbst
    };
    // Rückfall, falls der Dialog anders geschlossen wird – ein verspätetes close vom vorigen Öffnen
    // kommt, während der Dialog schon wieder offen ist, und wird ignoriert
    dialog.onclose = () => {
        if (!dialog.open) beantworte(null);
    };

    dialog.showModal();
    (erwartet ? eingabe : ok).focus();

    return new Promise((fertig) => {
        antworten = fertig;
    });
}
