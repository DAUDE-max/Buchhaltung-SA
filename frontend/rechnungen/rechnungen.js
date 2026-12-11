// Rechnungsliste: Filter, Suche, Sortierung. Die Ansicht öffnet sich als Dialog über der Liste.
// Die offene Rechnung steht im Hash (/rechnungen#5), damit Neuladen, Links und Zurück funktionieren.
import * as api from '../assets/js/api.js';
import { euro, datum, TYP, STATUS, vorlage, fuelle } from '../assets/js/format.js';
import * as ansicht from './ansicht.js';
import { vorschlagErfassen, restText } from '../assets/js/zahlung.js';

const tabelle = document.getElementById('liste');
const dialog = document.getElementById('ansicht');
const zustand = { spalte: 'datum', richtung: -1, typ: 'alle', nurEntwuerfe: false, suche: '' };
let alle = [];
let sichtbar = [];

// ---------- Liste ----------

// Entwürfe ohne Nummer zählen als größter Wert; bei Gleichstand die neueste zuerst
function vergleich(a, b) {
    const x = a[zustand.spalte] ?? '￿';
    const y = b[zustand.spalte] ?? '￿';
    return String(x).localeCompare(String(y), 'de') * zustand.richtung
        || b.datum.localeCompare(a.datum)
        || b.id - a.id;
}

function zeichne() {
    const begriff = zustand.suche.trim().toLowerCase();
    sichtbar = alle
        .filter((r) => zustand.typ === 'alle' || r.typ === zustand.typ)
        .filter((r) => !zustand.nurEntwuerfe || r.status === 'entwurf')
        .filter((r) => !begriff || `${r.nummer ?? ''} ${r.empfaenger} ${r.kunde}`.toLowerCase().includes(begriff))
        .sort(vergleich);

    for (const th of tabelle.querySelectorAll('th[data-spalte]')) {
        const aktiv = th.dataset.spalte === zustand.spalte;
        if (aktiv) th.setAttribute('aria-sort', zustand.richtung > 0 ? 'ascending' : 'descending');
        else th.removeAttribute('aria-sort');
        th.querySelector('span').textContent = aktiv ? (zustand.richtung > 0 ? '↑' : '↓') : '↕';
    }

    tabelle.tBodies[0].replaceChildren(...sichtbar.map((r) => {
        const zahlung = zahlungsstand(r);
        const zeile = fuelle(vorlage('zeile-vorlage'), {
            nummer: r.nummer ?? '—',
            empfaenger: r.empfaenger,
            datum: datum(r.datum),
            typ: TYP[r.typ],
            status: zahlung?.text ?? (r.storno_von ? 'Storno' : STATUS[r.status]),
            brutto: euro(r.brutto_cent),
        });
        zeile.classList.add(r.status);
        zeile.querySelector('.badge').classList.add(zahlung?.klasse ?? r.status);

        // Über die Spalte ansprechen: .bezahlt allein träfe auch das Badge „Bezahlt“
        const knopf = zeile.querySelector('.zahlung button');
        knopf.hidden = !r.offen;
        const erstattung = r.rest_cent < 0;
        knopf.querySelector('.lang').textContent = erstattung ? 'Erstattet?' : 'Bezahlt?';
        knopf.title = erstattung ? 'Erstattung über den offenen Betrag erfassen' : 'Zahlung über den offenen Rest erfassen';
        // Screenreader: welcher der vielen „Bezahlt?“-Knöpfe gemeint ist
        knopf.setAttribute('aria-label', `${r.nummer} ${erstattung ? 'als erstattet' : 'als bezahlt'} markieren`);
        knopf.onclick = (e) => {
            e.stopPropagation(); // sonst öffnet der Klick auch die Ansicht
            alsBezahlt(r, knopf);
        };
        zeile.dataset.id = r.id;
        // Klick irgendwo in der Zeile öffnet. Per Tastatur ist der Knopf in der ersten Zelle das Ziel –
        // sein Klick steigt zur Zeile auf (Enter und Leertaste macht der Browser daraus selbst).
        zeile.querySelector('.zeilen-knopf').setAttribute('aria-label',
            `${r.nummer ? `Rechnung ${r.nummer}` : 'Entwurf'} von ${r.empfaenger} öffnen`);
        zeile.onclick = () => oeffne(r.id);
        return zeile;
    }));
    document.getElementById('leer').hidden = sichtbar.length > 0;
}

// Versendete Rechnungen zeigen statt „Gesendet“ ihren Zahlungsstand.
// Teilbezahlt: der Rest, und ob eine Zahlungsaufforderung beim Kunden liegt.
function zahlungsstand(r) {
    if (r.status !== 'gesendet') return null;
    if (r.offen) {
        const erstattung = r.rest_cent < 0;
        return { text: restText(r) ?? (erstattung ? 'Erstattung offen' : 'Offen'), klasse: 'offen' };
    }
    if (r.soll_cent !== 0) return { text: r.soll_cent < 0 ? 'Erstattet' : 'Bezahlt', klasse: 'bezahlt' };
    return null; // Storno einer unbezahlten Rechnung: es fließt kein Geld
}

// Ein Klick, keine Rückfrage – dafür 10 Sekunden „Rückgängig“ (löscht genau diese Zahlung)
async function alsBezahlt(r, knopf) {
    if (knopf.disabled) return; // Doppelklick
    knopf.disabled = true;
    try {
        await vorschlagErfassen(r, neuLaden);
    } catch {
        knopf.disabled = false;
    }
}

async function neuLaden() {
    alle = await api.rechnungen();
    zeichne();
}

// ---------- Ansicht über den Hash ----------

// Ob wir den Hash-Eintrag selbst angelegt haben, steht im Verlauf (history.state) –
// so stimmt es auch nach Vor/Zurück im Browser, eine Modul-Variable vergisst das
function oeffne(id) {
    history.pushState({ ansicht: true }, '', `#${id}`); // neuer Eintrag: „Zurück“ schließt den Dialog
    route();
}

// Beim Blättern den Eintrag ersetzen – sonst bräuchte man nach 10 Rechnungen 10× „Zurück“
function zeige(id) {
    history.replaceState(history.state, '', `#${id}`);
    route();
}

function schliessen() {
    if (history.state?.ansicht) {
        history.back();
    } else {
        history.replaceState(null, '', location.pathname);
        route();
    }
}

function nachbarn(id) {
    const i = sichtbar.findIndex((r) => r.id === id);
    // Per Link geöffnete Rechnung, die der Filter ausblendet: kein Blättern
    if (i < 0) return { zurueck: null, vor: null };
    return { zurueck: sichtbar[i - 1]?.id ?? null, vor: sichtbar[i + 1]?.id ?? null };
}

const umgebung = { nachbarn, zeige, schliessen, geaendert: neuLaden };

async function route() {
    const text = location.hash.slice(1);
    if (!/^\d+$/.test(text)) {
        // kein oder ungültiger Hash (#abc, #0x1): Dialog zu, Hash weg
        if (text) history.replaceState(null, '', location.pathname);
        if (dialog.open) dialog.close();
        return;
    }
    const id = Number(text);
    try {
        await ansicht.oeffnen(id, umgebung);
    } catch {
        // z. B. Link auf einen gelöschten Entwurf
        history.replaceState(null, '', location.pathname);
        if (dialog.open) dialog.close();
    }
}

// Klick neben das Blatt auf den abgedunkelten Hintergrund = Zurück.
// Der Hintergrund gehört zum <dialog>: Ziel ist dann der Dialog selbst, aber außerhalb seines Rechtecks.
dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const innen = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!innen) schliessen();
});

// Esc: über unser schliessen(), damit der Hash mit weg ist
dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    schliessen();
});

// ←/→ blättern, ↑/↓ bleiben fürs Scrollen im Blatt. Nicht, solange ein Dialog darüber offen ist
// (Bestätigen, Zahlung erfassen – dort bewegen die Pfeile den Cursor –, Aufforderung).
const darueber = ['bestaetigen', 'zahlung-dialog', 'aufforderung'].map((id) => document.getElementById(id));
document.addEventListener('keydown', (e) => {
    if (!dialog.open || darueber.some((d) => d.open)) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const { zurueck, vor } = nachbarn(Number(location.hash.slice(1)));
    const ziel = e.key === 'ArrowLeft' ? zurueck : vor;
    if (ziel) zeige(ziel);
});

// ---------- Filter, Suche, Sortierung ----------

for (const chip of document.querySelectorAll('[data-typ]')) {
    chip.onclick = () => {
        zustand.typ = chip.dataset.typ;
        for (const c of document.querySelectorAll('[data-typ]')) c.setAttribute('aria-pressed', String(c === chip));
        zeichne();
    };
}

document.getElementById('nur-entwuerfe').onclick = (e) => {
    zustand.nurEntwuerfe = !zustand.nurEntwuerfe;
    e.currentTarget.setAttribute('aria-pressed', String(zustand.nurEntwuerfe));
    zeichne();
};

document.getElementById('suche').oninput = (e) => {
    zustand.suche = e.target.value;
    zeichne();
};

for (const th of tabelle.querySelectorAll('th[data-spalte]')) {
    th.querySelector('button').onclick = () => {
        const spalte = th.dataset.spalte;
        if (zustand.spalte === spalte) zustand.richtung *= -1;
        else Object.assign(zustand, { spalte, richtung: spalte === 'datum' ? -1 : 1 });
        zeichne();
    };
}

window.addEventListener('popstate', route);

await neuLaden();
await route();

// Aus dem Formular kommend: /rechnungen?drucken#5 → Ansicht öffnen und Druckdialog zeigen
if (new URLSearchParams(location.search).has('drucken') && dialog.open) {
    history.replaceState(null, '', location.pathname + location.hash);
    window.print();
}
