// Ansicht einer Rechnung im <dialog id="ansicht">: A4-Blatt und Aktionsleiste
import * as api from '../assets/js/api.js';
import { bestaetigen } from '../assets/js/bestaetigen.js';
import { euro, datum, zahl, vorlage, fuelle } from '../assets/js/format.js';
import { hinweis } from '../assets/js/hinweis.js';

const dialog = document.getElementById('ansicht');
const statuszeile = document.getElementById('statuszeile');
const knopf = (aktion) => dialog.querySelector(`[data-aktion="${aktion}"]`);

// Warum eine Aktion gerade nicht geht – null heißt: erlaubt
function sperrgruende(r, empfaenger) {
    if (r.status === 'storniert') {
        return { senden: 'Storniert', bearbeiten: 'Storniert', storno: 'Bereits storniert' };
    }
    if (r.status === 'gesendet') {
        return {
            senden: 'Bereits versendet',
            bearbeiten: 'Bereits versendet',
            storno: r.storno_von ? 'Eine Stornorechnung kann nicht storniert werden'
                : empfaenger.email ? null : 'Empfänger hat keine E-Mail-Adresse – die Stornorechnung kann nicht verschickt werden',
        };
    }
    return {
        senden: empfaenger.email ? null : 'Empfänger hat keine E-Mail-Adresse – in den Stammdaten nachtragen',
        bearbeiten: null,
        storno: 'Noch nicht versendet',
    };
}

function statustext(r, empfaenger) {
    if (r.status === 'entwurf') return 'Entwurf – die Rechnungsnummer wird beim Senden vergeben.';
    const an = empfaenger.email ? ` an ${empfaenger.email}` : '';
    if (r.status === 'storniert') {
        const durch = r.storniert_durch ? ` durch ${r.storniert_durch}` : '';
        const gezahlt = r.bezahlt_am ? ` War am ${datum(r.bezahlt_am)} bezahlt.` : '';
        return `Storniert${durch}. Versendet am ${datum(r.gesendet_am)}${an}.${gezahlt}`;
    }
    const zahlung = r.bezahlt_am
        ? ` ${r.storno_von ? 'Erstattet' : 'Bezahlt'} am ${datum(r.bezahlt_am)}.`
        : r.offen ? ` ${r.storno_von ? 'Erstattung' : 'Zahlung'} offen.` : '';
    if (r.storno_von) return `Stornorechnung zu ${r.storno_von}, versendet am ${datum(r.gesendet_am)}${an}.${zahlung}`;
    return `Versendet am ${datum(r.gesendet_am)}${an}.${zahlung}`;
}

// Gesperrte Knöpfe bleiben klickbar (aria-disabled statt disabled) und erklären beim Klick,
// warum es nicht geht – ein Tooltip allein reicht nicht, auf dem Tablet gibt es kein Hover.
function belege(aktion, grund, ausfuehren) {
    const k = knopf(aktion);
    if (grund) k.setAttribute('aria-disabled', 'true');
    else k.removeAttribute('aria-disabled');
    k.title = grund ?? '';
    k.onclick = async () => {
        if (!grund) {
            // Während die Aktion läuft, ist der Knopf zu – ein Doppelklick löst sie nicht zweimal aus
            if (k.dataset.laeuft) return;
            k.dataset.laeuft = '1';
            try {
                await ausfuehren();
            } catch (fehler) {
                statuszeile.textContent = fehler.message;
            } finally {
                delete k.dataset.laeuft;
            }
            return;
        }
        statuszeile.textContent = grund;
        statuszeile.classList.remove('blinken');
        void statuszeile.offsetWidth; // Animation neu starten
        statuszeile.classList.add('blinken');
        // Nach ein paar Sekunden wieder den normalen Status zeigen
        clearTimeout(grundZeitgeber);
        grundZeitgeber = setTimeout(() => { statuszeile.textContent = normalerStatus; }, 4000);
    };
}

let grundZeitgeber;
let normalerStatus = '';

// umgebung: { nachbarn(id) → {zurueck, vor}, zeige(id), schliessen(), geaendert() }
export async function oeffnen(id, umgebung) {
    const [r, stamm] = await Promise.all([api.rechnung(id), api.stammdaten()]);
    const summe = await api.berechnen(r.positionen);
    const empfaenger = api.empfaengerVon(r, stamm);
    const gruende = sperrgruende(r, empfaenger);

    normalerStatus = statustext(r, empfaenger);
    clearTimeout(grundZeitgeber);
    statuszeile.textContent = normalerStatus;
    statuszeile.classList.remove('blinken');
    document.getElementById('erechnung-hinweis').hidden = !(r.typ === 'erechnung' && r.status !== 'entwurf');

    belege('senden', gruende.senden, () => sendenMitBestaetigung(r, empfaenger, summe, umgebung));
    belege('drucken', null, () => window.print());
    belege('bearbeiten', gruende.bearbeiten, () => { location.href = `/rechnungen/bearbeiten?id=${r.id}`; });
    belege('storno', gruende.storno, () => stornierenMitBestaetigung(r, empfaenger, summe, umgebung));

    // Am Anfang bzw. Ende der Liste verschwindet der Pfeil
    const { zurueck, vor } = umgebung.nachbarn(r.id);
    knopf('zurueck').hidden = !zurueck;
    knopf('zurueck').onclick = () => umgebung.zeige(zurueck);
    knopf('vor').hidden = !vor;
    knopf('vor').onclick = () => umgebung.zeige(vor);
    knopf('schliessen').onclick = umgebung.schliessen;

    // Bezahlt: nur sichtbar, solange die Rechnung auf Geld wartet
    const bezahlt = knopf('bezahlt');
    bezahlt.hidden = !r.offen;
    bezahlt.textContent = r.storno_von ? '✓ Erstattet' : '✓ Bezahlt';
    bezahlt.title = r.storno_von ? 'Als erstattet markieren' : 'Als bezahlt markieren';
    bezahlt.onclick = async () => {
        if (bezahlt.dataset.laeuft) return; // Doppelklick
        bezahlt.dataset.laeuft = '1';
        try {
            await api.bezahltSetzen(r.id, true);
        } catch (fehler) {
            statuszeile.textContent = fehler.message;
            return;
        } finally {
            delete bezahlt.dataset.laeuft;
        }
        await umgebung.geaendert();
        await oeffnen(r.id, umgebung);
        hinweis(`${r.nummer} als ${r.storno_von ? 'erstattet' : 'bezahlt'} markiert`, async () => {
            await api.bezahltSetzen(r.id, false);
            await umgebung.geaendert();
            // Über die Umgebung zeigen: hält den Hash richtig, auch wenn inzwischen weitergeblättert wurde
            umgebung.zeige(r.id);
        });
    };

    document.getElementById('blatt-platz').replaceChildren(blatt(r, stamm, summe, empfaenger));
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
}

async function sendenMitBestaetigung(r, empfaenger, summe, umgebung) {
    const nummer = await api.naechsteNummer();
    const eingabe = await bestaetigen({
        titel: 'Rechnung wirklich senden?',
        zusammenfassung: [
            ['An', `${empfaenger.name} (${empfaenger.email})`],
            ['Betrag', euro(summe.brutto_cent)],
            ['Format', r.typ === 'erechnung' ? 'E-Rechnung (XRechnung-XML)' : 'PDF per E-Mail'],
            ['Nummer', nummer],
        ],
        warnung: 'Danach kann die Rechnung nicht mehr geändert werden.',
        erwartet: nummer,
        knopf: 'Senden',
    });
    if (!eingabe) return;
    try {
        await api.senden(r.id, eingabe);
    } catch (fehler) {
        statuszeile.textContent = fehler.message;
        return;
    }
    await umgebung.geaendert();
    oeffnen(r.id, umgebung);
}

async function stornierenMitBestaetigung(r, empfaenger, summe, umgebung) {
    const neueNummer = await api.naechsteNummer();
    const eingabe = await bestaetigen({
        titel: `Rechnung ${r.nummer} stornieren?`,
        zusammenfassung: [
            ['Erzeugt', `Stornorechnung ${neueNummer}`],
            ['Betrag', euro(-summe.brutto_cent)],
            ['An', empfaenger.email ? `${empfaenger.name} (${empfaenger.email})` : empfaenger.name],
        ],
        warnung: 'Die Stornorechnung wird sofort verschickt. Das lässt sich nicht rückgängig machen.',
        erwartet: r.nummer,
        knopf: 'Stornieren',
        gefahr: true,
    });
    if (!eingabe) return;
    let stornoId;
    try {
        stornoId = await api.stornieren(r.id, eingabe);
    } catch (fehler) {
        statuszeile.textContent = fehler.message;
        return;
    }
    await umgebung.geaendert();
    umgebung.zeige(stornoId);
}

function zahlungstext(r, summe) {
    if (summe.brutto_cent >= 0) return 'Bitte überweisen Sie den Gesamtbetrag innerhalb von 14 Tagen unter Angabe der Rechnungsnummer.';
    // Storno einer nie bezahlten Rechnung: es gibt nichts zu erstatten
    if (r.original_bezahlt === false) return `Die Rechnung ${r.storno_von} ist damit aufgehoben. Es ist nichts zu zahlen.`;
    return 'Der Betrag wird Ihnen erstattet.';
}

function blatt(r, stamm, summe, empfaenger) {
    const { absender } = stamm;
    const patient = stamm.patienten.find((p) => p.id === r.patient_id);
    const seite = vorlage('blatt-vorlage');

    fuelle(seite, {
        absenderzeile: `${absender.name} · ${absender.strasse} · ${absender.ort}`,
        empfaenger: empfaenger.name,
        anschrift: empfaenger.anschrift,
        nummer: r.nummer ?? '— (Entwurf)',
        datum: datum(r.datum),
        leistung: `${datum(r.leistung_von)} – ${datum(r.leistung_bis)}`,
        versichertennr: patient.versichertennr,
        titel: r.storno_von ? `Stornorechnung zu Rechnung ${r.storno_von}` : 'Rechnung',
        patient: patient.name,
        zahlung: zahlungstext(r, summe),
        'fuss-name': `${absender.name} · ${absender.email}`,
        'fuss-steuer': `Steuernr. ${absender.steuernummer}`,
        'fuss-bank': `${absender.bank} · IBAN ${absender.iban}`,
    });
    seite.classList.toggle('entwurf', r.status === 'entwurf');
    // Versicherten-Nr. und Leistungsempfänger nur, wenn die Kasse die Rechnung bekommt
    const anKasse = empfaenger.ist_kasse;
    for (const k of seite.querySelectorAll('.versichertennr')) k.hidden = !(anKasse && patient.versichertennr);
    seite.querySelector('.leistungsempfaenger').hidden = !anKasse;

    seite.querySelector('.posten tbody').replaceChildren(...summe.zeilen.map((z, i) => fuelle(vorlage('posten-vorlage'), {
        pos: i + 1,
        text: z.text,
        menge: `${zahl(z.menge)} ${z.einheit}`,
        einzelpreis: euro(z.einzelpreis_cent),
        satz: `${z.steuersatz} %`,
        betrag: euro(z.netto_cent),
    })));

    const summen = [
        fuelle(vorlage('summe-vorlage'), { name: 'Nettobetrag', wert: euro(summe.netto_cent) }),
        // Ein Satz allein: nur die USt-Zeile (0 % braucht dann keine). Gemischte Sätze: jeden zeigen, auch 0 %,
        // damit die Nettoanteile aufgehen
        ...summe.gruppen.filter((g) => g.steuersatz > 0 || summe.gruppen.length > 1).map((g) => fuelle(vorlage('summe-vorlage'), {
            name: g.steuersatz > 0 ? `zzgl. ${g.steuersatz} % USt auf ${euro(g.netto_cent)}` : `steuerfrei: ${euro(g.netto_cent)}`,
            wert: euro(g.ust_cent),
        })),
    ];
    const gesamt = fuelle(vorlage('summe-vorlage'), { name: 'Gesamtbetrag', wert: euro(summe.brutto_cent) });
    gesamt.classList.add('gesamt');
    seite.querySelector('.summen tbody').replaceChildren(...summen, gesamt);

    const hinweise = [...new Set(summe.zeilen.map((z) => z.steuerhinweis).filter(Boolean))];
    seite.querySelector('.steuerhinweise').replaceChildren(...hinweise.map((h) => {
        const p = document.createElement('p');
        p.className = 'steuerhinweis';
        p.textContent = h;
        return p;
    }));
    return seite;
}
