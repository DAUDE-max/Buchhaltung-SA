// Kurzer Hinweis unten am Bildschirm, optional mit „Rückgängig“ (z. B. nach „✓ Bezahlt“).
// Statt einer Rückfrage vorher: sofort ausführen, kurz rückgängig machen lassen.

let element;
let zeitgeber;

function holeElement() {
    if (element) return element;
    element = document.createElement('div');
    element.className = 'hinweis-leiste';
    element.setAttribute('role', 'status');
    element.hidden = true;
    element.append(document.createElement('span'), document.createElement('button'));
    element.querySelector('button').type = 'button';
    element.querySelector('button').textContent = 'Rückgängig';
    document.body.append(element);
    return element;
}

export function hinweis(text, rueckgaengig, dauer = 10000) {
    const leiste = holeElement();
    // Ein offener <dialog> liegt im „top layer“ über allem – der Hinweis muss dann in den Dialog.
    // Schließt der Dialog, wandert der Hinweis zurück auf die Seite, damit „Rückgängig“ erreichbar bleibt.
    const offenerDialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    (offenerDialog ?? document.body).append(leiste);
    offenerDialog?.addEventListener('close', () => document.body.append(leiste), { once: true });

    leiste.querySelector('span').textContent = text;
    const knopf = leiste.querySelector('button');
    knopf.hidden = !rueckgaengig;
    knopf.onclick = async () => {
        verstecken();
        await rueckgaengig();
    };
    // Solange „Rückgängig“ den Fokus hat, verschwindet der Hinweis nicht
    knopf.onfocus = () => clearTimeout(zeitgeber);
    knopf.onblur = () => { zeitgeber = setTimeout(verstecken, dauer); };
    leiste.hidden = false;
    clearTimeout(zeitgeber);
    zeitgeber = setTimeout(verstecken, dauer);
    // Der auslösende Knopf verschwindet meist (z. B. „Bezahlt?“) – Fokus nicht ins Leere fallen lassen
    if (rueckgaengig) knopf.focus();
}

function verstecken() {
    clearTimeout(zeitgeber);
    holeElement().hidden = true;
}
