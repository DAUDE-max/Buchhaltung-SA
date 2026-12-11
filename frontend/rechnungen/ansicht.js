// Ansicht einer Rechnung im <dialog id="ansicht">: A4-Blatt, Aktionsleiste und darunter die Zahlungen.
// Von hier aus auch: Zahlung erfassen (eigener kleiner Dialog) und Zahlungsaufforderung an den Kunden (Vorschau-Blatt).
import * as api from '../assets/js/api.js';
import { bestaetigen } from '../assets/js/bestaetigen.js';
import { euro, datum, zahl, vorlage, fuelle, zahlAusText } from '../assets/js/format.js';
import { hinweis } from '../assets/js/hinweis.js';
import { vorschlagErfassen, zahlerText } from '../assets/js/zahlung.js';

const dialog = document.getElementById('ansicht');
const statuszeile = document.getElementById('statuszeile');
const zahlungsBereich = document.getElementById('zahlungen');
const zahlungsDialog = document.getElementById('zahlung-dialog');
const aufforderungsDialog = document.getElementById('aufforderung');
const knopf = (aktion) => dialog.querySelector(`[data-aktion="${aktion}"]`);

const PREIS = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Warum eine Aktion gerade nicht geht – null heißt: erlaubt.
// Die Texte zu Zahlung und Aufforderung sind dieselben, mit denen die API ablehnt.
function sperrgruende(r, empfaenger) {
    const zahlung = r.status === 'entwurf' ? 'Noch nicht versendet'
        : r.status === 'storniert' ? 'Rechnung ist storniert'
            : r.rest_cent === 0 ? 'Diese Rechnung wartet auf keine Zahlung' : null;
    const aufforderung = r.status === 'entwurf' ? 'Noch nicht versendet'
        : r.status === 'storniert' ? 'Rechnung ist storniert'
            : !r.empfaenger_kt_id ? 'Nur bei Rechnungen an einen Kostenträger'
                : !r.zahlungen.some((z) => z.von === 'kasse') ? 'Erst die Zahlung der Kasse erfassen'
                    : r.rest_cent <= 0 ? 'Kein Rest offen' : null;
    const entfernen = r.status === 'gesendet' ? null : 'Rechnung ist storniert – Zahlungen bleiben erfasst';
    if (r.status === 'storniert') {
        return { senden: 'Storniert', bearbeiten: 'Storniert', storno: 'Bereits storniert', zahlung, aufforderung, entfernen };
    }
    if (r.status === 'gesendet') {
        return {
            senden: 'Bereits versendet',
            bearbeiten: 'Bereits versendet',
            storno: r.storno_von ? 'Eine Stornorechnung kann nicht storniert werden'
                : empfaenger.email ? null : 'Empfänger hat keine E-Mail-Adresse – die Stornorechnung kann nicht verschickt werden',
            zahlung, aufforderung, entfernen,
        };
    }
    return {
        senden: empfaenger.email ? null : 'Empfänger hat keine E-Mail-Adresse – in den Stammdaten nachtragen',
        bearbeiten: null,
        storno: 'Noch nicht versendet',
        zahlung, aufforderung, entfernen,
    };
}

// Zahlungsstand in einem Satz: „Teilweise bezahlt, Rest 16,20 € offen. Aufforderung gesendet am …“
function zahlungssatz(r) {
    const letzte = r.zahlungen.map((z) => z.datum).sort().at(-1);
    let satz;
    if (r.storno_von) {
        if (r.soll_cent === 0) return ''; // Storno einer unbezahlten Rechnung: es fließt kein Geld
        if (!r.offen) satz = `Erstattet am ${datum(letzte)}.`;
        else if (r.bezahlt_cent) satz = `Teilweise erstattet, noch ${euro(-r.rest_cent)} offen.`;
        else satz = `Erstattung über ${euro(-r.rest_cent)} offen.`;
    } else if (!r.offen) {
        satz = `Bezahlt am ${datum(letzte)}.`;
    } else {
        satz = r.bezahlt_cent ? `Teilweise bezahlt, Rest ${euro(r.rest_cent)} offen.` : 'Zahlung offen.';
    }
    const aufforderung = r.aufforderungen.at(-1);
    if (aufforderung && r.offen) satz += ` Aufforderung ${aufforderung.weg === 'email' ? 'gesendet' : 'gedruckt'} am ${datum(aufforderung.datum)}.`;
    return ` ${satz}`;
}

function statustext(r, empfaenger) {
    if (r.status === 'entwurf') return 'Entwurf – die Rechnungsnummer wird beim Senden vergeben.';
    const an = empfaenger.email ? ` an ${empfaenger.email}` : '';
    if (r.status === 'storniert') {
        const durch = r.storniert_durch ? ` durch ${r.storniert_durch}` : '';
        const gezahlt = r.bezahlt_cent ? ` Darauf gezahlt: ${euro(r.bezahlt_cent)}.` : '';
        return `Storniert${durch}. Versendet am ${datum(r.gesendet_am)}${an}.${gezahlt}`;
    }
    if (r.storno_von) return `Stornorechnung zu ${r.storno_von}, versendet am ${datum(r.gesendet_am)}${an}.${zahlungssatz(r)}`;
    return `Versendet am ${datum(r.gesendet_am)}${an}.${zahlungssatz(r)}`;
}

// Gesperrte Knöpfe bleiben klickbar (aria-disabled statt disabled) und erklären beim Klick,
// warum es nicht geht – ein Tooltip allein reicht nicht, auf dem Tablet gibt es kein Hover.
// Knöpfe im Zahlungsbereich melden sich in dessen eigener Statuszeile (die obere ist dort weggescrollt).
function belege(k, grund, ausfuehren) {
    if (grund) k.setAttribute('aria-disabled', 'true');
    else k.removeAttribute('aria-disabled');
    k.title = grund ?? '';
    k.onclick = async () => {
        // Erst beim Klick suchen: Zeilen der Zahlungsliste hängen beim Belegen noch nicht im Dokument
        const zeile = k.closest('.zahlungen')?.querySelector('.statuszeile') ?? statuszeile;
        const normal = () => (zeile === statuszeile ? normalerStatus : '');
        if (!grund) {
            // Während die Aktion läuft, ist der Knopf zu – ein Doppelklick löst sie nicht zweimal aus
            if (k.dataset.laeuft) return;
            k.dataset.laeuft = '1';
            try {
                await ausfuehren();
            } catch (fehler) {
                zeile.textContent = fehler.message;
            } finally {
                delete k.dataset.laeuft;
            }
            return;
        }
        zeile.textContent = grund;
        zeile.classList.remove('blinken');
        void zeile.offsetWidth; // Animation neu starten
        zeile.classList.add('blinken');
        // Nach ein paar Sekunden wieder den normalen Status zeigen
        clearTimeout(grundZeitgeber);
        grundZeitgeber = setTimeout(() => { zeile.textContent = normal(); }, 4000);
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

    belege(knopf('senden'), gruende.senden, () => sendenMitBestaetigung(r, empfaenger, summe, umgebung));
    belege(knopf('drucken'), null, () => window.print());
    belege(knopf('bearbeiten'), gruende.bearbeiten, () => { location.href = `/rechnungen/bearbeiten?id=${r.id}`; });
    belege(knopf('storno'), gruende.storno, () => stornierenMitBestaetigung(r, empfaenger, summe, umgebung));

    // Am Anfang bzw. Ende der Liste verschwindet der Pfeil
    const { zurueck, vor } = umgebung.nachbarn(r.id);
    knopf('zurueck').hidden = !zurueck;
    knopf('zurueck').onclick = () => umgebung.zeige(zurueck);
    knopf('vor').hidden = !vor;
    knopf('vor').onclick = () => umgebung.zeige(vor);
    knopf('schliessen').onclick = umgebung.schliessen;

    // Neu zeichnen nach einer Änderung; nach „Rückgängig“ über die Umgebung zeigen –
    // das hält den Hash richtig, auch wenn inzwischen weitergeblättert wurde
    const neu = async () => {
        await umgebung.geaendert();
        await oeffnen(r.id, umgebung);
    };
    const nachRueckgaengig = async () => {
        await umgebung.geaendert();
        umgebung.zeige(r.id);
    };

    // ✓ Bezahlt: nur sichtbar, solange die Rechnung auf Geld wartet. Erfasst mit einem Klick den Vorschlag (den ganzen Rest).
    const bezahlt = knopf('bezahlt');
    const vorschlag = api.zahlungsVorschlag(r);
    bezahlt.hidden = !r.offen;
    bezahlt.textContent = r.rest_cent < 0 ? '✓ Erstattet' : r.bezahlt_cent ? '✓ Rest bezahlt' : '✓ Bezahlt';
    bezahlt.title = r.rest_cent < 0
        ? `Erstattung über ${euro(-vorschlag.betrag_cent)} ${zahlerText(vorschlag.von, true)} erfassen`
        : `Zahlung über ${euro(vorschlag.betrag_cent)} ${zahlerText(vorschlag.von, false)} erfassen`;
    bezahlt.onclick = async () => {
        if (bezahlt.dataset.laeuft) return; // Doppelklick
        bezahlt.dataset.laeuft = '1';
        try {
            await vorschlagErfassen(r, neu, nachRueckgaengig);
        } catch (fehler) {
            statuszeile.textContent = fehler.message;
        } finally {
            delete bezahlt.dataset.laeuft;
        }
    };

    document.getElementById('blatt-platz').replaceChildren(blatt(r, stamm, summe, empfaenger));
    zeigeZahlungen(r, stamm, gruende, neu, nachRueckgaengig, umgebung);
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
            // Erstattet wird nur, was tatsächlich gezahlt wurde
            ['Zu erstatten', r.bezahlt_cent ? euro(r.bezahlt_cent) : 'nichts – es wurde nichts gezahlt'],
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

// ---------- Zahlungen ----------

// „Kasse (AOK Bayern)“ bzw. „Kunde“
function zahlerName(von, kasse) {
    if (von === 'kunde') return 'Kunde';
    return kasse ? `Kasse (${kasse.name})` : 'Kasse';
}

function zeigeZahlungen(r, stamm, gruende, neu, nachRueckgaengig, umgebung) {
    // Entwürfe und Stornos unbezahlter Rechnungen: hier fließt kein Geld
    zahlungsBereich.hidden = r.status === 'entwurf' || (r.soll_cent === 0 && !r.zahlungen.length);
    if (zahlungsBereich.hidden) return;
    const kasse = stamm.kostentraeger.find((k) => k.id === r.empfaenger_kt_id);
    const erstattung = r.soll_cent < 0;

    fuelle(zahlungsBereich, {
        titel: erstattung ? 'Erstattung' : 'Zahlungen',
        keine: erstattung ? 'Noch nichts erstattet.' : 'Noch keine Zahlung erfasst.',
        'soll-name': erstattung ? 'Zu erstatten' : 'Rechnungsbetrag',
        soll: euro(r.soll_cent),
        'bezahlt-name': erstattung ? 'Erstattet' : 'Bezahlt',
        bezahlt: euro(r.bezahlt_cent),
        rest: euro(r.rest_cent),
    });
    zahlungsBereich.querySelector('.statuszeile').textContent = '';
    zahlungsBereich.querySelector('.keine-zahlung').hidden = r.zahlungen.length > 0;
    zahlungsBereich.querySelector('.rest').classList.toggle('offen', r.offen);
    // Storniertes Original: Es wird nichts mehr gefordert – ein „Rest“ wäre irreführend
    zahlungsBereich.querySelector('.rest').hidden = r.status === 'storniert';

    zahlungsBereich.querySelector('.zahlungsliste tbody').replaceChildren(...r.zahlungen.map((z) => {
        const zeile = fuelle(vorlage('zahlung-vorlage'), {
            datum: datum(z.datum),
            von: erstattung ? `an ${zahlerName(z.von, kasse)}` : zahlerName(z.von, kasse),
            betrag: euro(z.betrag_cent),
        });
        const entfernen = zeile.querySelector('.entfernen');
        entfernen.setAttribute('aria-label', `Zahlung vom ${datum(z.datum)} über ${euro(z.betrag_cent)} entfernen`);
        // Ohne Rückfrage, dafür „Rückgängig“: erfasst dieselbe Zahlung wieder
        belege(entfernen, gruende.entfernen, async () => {
            await api.zahlungLoeschen(r.id, z.id);
            await neu();
            hinweis(`Zahlung über ${euro(z.betrag_cent)} entfernt`, async () => {
                await api.zahlungErfassen(r.id, { datum: z.datum, betrag_cent: z.betrag_cent, von: z.von });
                await nachRueckgaengig();
            });
        });
        return zeile;
    }));

    zahlungsBereich.querySelector('.aufforderungen').replaceChildren(...r.aufforderungen.map((a) => {
        const li = document.createElement('li');
        li.textContent = `Zahlungsaufforderung über ${euro(a.betrag_cent)} ${a.weg === 'email' ? 'per E-Mail gesendet' : 'gedruckt'} am ${datum(a.datum)}`;
        return li;
    }));

    const zahlung = knopf('zahlung');
    zahlung.textContent = erstattung ? 'Erstattung erfassen…' : 'Zahlung erfassen…';
    belege(zahlung, gruende.zahlung, () => zahlungsDialogOeffnen(r, kasse, neu));

    // Aufforderung gibt es nur, wenn die Rechnung an eine Kasse ging – bei Privatrechnungen und Stornos gar nicht erst zeigen
    const aufforderung = knopf('aufforderung');
    aufforderung.hidden = !r.empfaenger_kt_id || Boolean(r.storno_von);
    belege(aufforderung, gruende.aufforderung, () => aufforderungZeigen(r, stamm, kasse, umgebung));
}

// Kleiner Dialog, vorbefüllt mit dem Vorschlag. Bei Stornos wird ein positiver Betrag eingegeben
// und als Erstattung (negativ) gespeichert – Minuszeichen tippt niemand gern.
function zahlungsDialogOeffnen(r, kasse, fertig) {
    const form = zahlungsDialog.querySelector('form');
    const fehler = form.querySelector('.fehler');
    const speichern = form.querySelector('[type="submit"]');
    const vorschlag = api.zahlungsVorschlag(r);
    const erstattung = r.rest_cent < 0;

    fuelle(form, {
        titel: erstattung ? 'Erstattung erfassen' : 'Zahlung erfassen',
        info: `Rechnung ${r.nummer} · ${erstattung ? 'noch zu erstatten' : 'offen'}: ${euro(Math.abs(r.rest_cent))}`,
        'betrag-name': erstattung ? 'Erstatteter Betrag in €' : 'Betrag in €',
        'von-name': erstattung ? 'Erstattet an' : 'Gezahlt von',
        kasse: zahlerName('kasse', kasse),
        kunde: 'Kunde',
    });
    form.elements.datum.value = vorschlag.datum;
    form.elements.datum.max = api.heute();
    form.elements.betrag.value = PREIS.format(Math.abs(vorschlag.betrag_cent) / 100);
    for (const radio of form.elements.von) radio.checked = radio.value === vorschlag.von;
    // Privatrechnung: Geld kommt nur vom Kunden – keine Wahl nötig
    form.querySelector('.von').hidden = !r.empfaenger_kt_id;
    fehler.hidden = true;

    const zeigeFehler = (text) => {
        fehler.textContent = text;
        fehler.hidden = false;
    };
    form.querySelector('[data-rolle="abbrechen"]').onclick = () => zahlungsDialog.close();
    // Enter in einem Feld schickt das Formular ab = Speichern
    form.onsubmit = async (e) => {
        e.preventDefault();
        if (speichern.disabled) return; // Doppelklick
        const wert = zahlAusText(form.elements.betrag.value);
        if (!Number.isFinite(wert) || wert <= 0) {
            zeigeFehler('Betrag angeben, z. B. 38,50');
            return;
        }
        const betrag_cent = Math.round(wert * 100) * (erstattung ? -1 : 1);
        const von = form.elements.von.value;
        speichern.disabled = true;
        let id;
        try {
            ({ id } = await api.zahlungErfassen(r.id, { datum: form.elements.datum.value, betrag_cent, von }));
        } catch (f) {
            zeigeFehler(f.message);
            return;
        } finally {
            speichern.disabled = false;
        }
        zahlungsDialog.close();
        await fertig();
        hinweis(`${r.nummer}: ${erstattung ? 'Erstattung' : 'Zahlung'} ${euro(Math.abs(betrag_cent))} ${zahlerText(von, erstattung)} erfasst`, async () => {
            await api.zahlungLoeschen(r.id, id);
            await fertig();
        });
    };

    zahlungsDialog.showModal();
    form.elements.betrag.focus();
    form.elements.betrag.select();
}

// ---------- Zahlungsaufforderung ----------

// „Huber, Anna“ → „Anna Huber“ für die Anrede
const anzeigeName = (name) => name.split(',').map((t) => t.trim()).filter(Boolean).reverse().join(' ');

function inTagen(tage) {
    const d = new Date();
    d.setDate(d.getDate() + tage);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Vorschau als Blatt, adressiert an den Kunden. Mit E-Mail: „Senden“, sonst „Drucken“ (Weg bestimmt die API).
function aufforderungZeigen(r, stamm, kasse, umgebung) {
    const kunde = stamm.kunden.find((k) => k.id === r.kunde_id);
    const perMail = Boolean(kunde.email);
    const status = aufforderungsDialog.querySelector('.statuszeile');
    const senden = aufforderungsDialog.querySelector('[data-rolle="senden"]');

    document.getElementById('aufforderung-platz').replaceChildren(aufforderungsBlatt(r, stamm, kunde, kasse));
    const frueher = r.aufforderungen.at(-1);
    status.textContent = (perMail
        ? `Geht per E-Mail an ${kunde.email}.`
        : `${kunde.name} hat keine E-Mail-Adresse – bitte ausdrucken und per Post schicken.`)
        + (frueher ? ` Schon ${r.aufforderungen.length}× aufgefordert, zuletzt am ${datum(frueher.datum)}.` : '');
    senden.textContent = perMail ? 'Senden' : 'Drucken';
    aufforderungsDialog.querySelector('[data-rolle="schliessen"]').onclick = () => aufforderungsDialog.close();

    senden.onclick = async () => {
        if (senden.dataset.laeuft) return; // Doppelklick
        senden.dataset.laeuft = '1';
        let weg;
        try {
            // Einfache Rückfrage reicht: Es geht nur um eine Bitte, keine neue Forderung
            if (perMail && !await bestaetigen({
                titel: 'Zahlungsaufforderung senden?',
                zusammenfassung: [
                    ['An', `${kunde.name} (${kunde.email})`],
                    ['Ihr Anteil', euro(r.rest_cent)],
                    ['Zur Rechnung', r.nummer],
                ],
                warnung: 'Die Aufforderung wird sofort per E-Mail verschickt.',
                knopf: 'Senden',
            })) return;
            ({ weg } = await api.aufforderungSenden(r.id));
            if (weg === 'druck') window.print();
        } catch (fehler) {
            status.textContent = fehler.message;
            return;
        } finally {
            delete senden.dataset.laeuft;
        }
        aufforderungsDialog.close();
        await umgebung.geaendert();
        await oeffnen(r.id, umgebung);
        hinweis(weg === 'email' ? `Zahlungsaufforderung an ${kunde.email} gesendet` : 'Zahlungsaufforderung gedruckt');
    };

    aufforderungsDialog.showModal();
    aufforderungsDialog.scrollTop = 0;
}

function aufforderungsBlatt(r, stamm, kunde, kasse) {
    const { absender } = stamm;
    const seite = vorlage('aufforderung-vorlage');
    const kassenZahlungen = r.zahlungen.filter((z) => z.von === 'kasse');
    const vomKunden = r.zahlungen.filter((z) => z.von === 'kunde').reduce((s, z) => s + z.betrag_cent, 0);
    const kassenName = kasse?.name ?? 'Ihre Pflegekasse';

    fuelle(seite, {
        absenderzeile: `${absender.name} · ${absender.strasse} · ${absender.ort}`,
        kunde: kunde.name,
        anschrift: kunde.anschrift,
        datum: datum(api.heute()),
        nummer: r.nummer,
        bezug: `zur Rechnung ${r.nummer} vom ${datum(r.datum)}, Leistungszeitraum ${datum(r.leistung_von)} – ${datum(r.leistung_bis)}`,
        anrede: `Guten Tag ${anzeigeName(kunde.name)},`,
        warum: `unsere Rechnung haben wir direkt mit Ihrer Pflegekasse (${kassenName}) abgerechnet. Die Kasse hat davon nur einen Teil übernommen – `
            + 'der Entlastungsbetrag für diesen Zeitraum ist ausgeschöpft bzw. wurde nicht vollständig übernommen. '
            + 'Den übrigen Betrag tragen Sie als Eigenanteil selbst.',
        bitte: `Bitte überweisen Sie den Betrag bis ${datum(inTagen(14))} auf unser Konto:`,
        kontoinhaber: absender.name,
        iban: absender.iban,
        bank: absender.bank,
        betrag: euro(r.rest_cent),
        verwendungszweck: r.nummer,
        dank: `Vielen Dank! Bei Fragen melden Sie sich gern${absender.email ? ` unter ${absender.email}` : ''}.`,
        gruss: absender.name,
        'fuss-name': `${absender.name} · ${absender.email}`,
        'fuss-steuer': `Steuernr. ${absender.steuernummer}`,
        'fuss-bank': `${absender.bank} · IBAN ${absender.iban}`,
    });

    const zeile = (name, wert) => fuelle(vorlage('summe-vorlage'), { name, wert });
    const anteil = zeile('Ihr Anteil', euro(r.rest_cent));
    anteil.classList.add('gesamt', 'anteil');
    seite.querySelector('.summen tbody').replaceChildren(
        zeile('Rechnungsbetrag', euro(r.brutto_cent)),
        ...kassenZahlungen.map((z) => zeile(`von Ihrer Pflegekasse (${kassenName}) bezahlt am ${datum(z.datum)}`, euro(-z.betrag_cent))),
        ...(vomKunden ? [zeile('bereits von Ihnen bezahlt', euro(-vomKunden))] : []),
        anteil,
    );
    return seite;
}

// ---------- Rechnungsblatt ----------

function zahlungstext(r, summe) {
    if (summe.brutto_cent >= 0) return 'Bitte überweisen Sie den Gesamtbetrag innerhalb von 14 Tagen unter Angabe der Rechnungsnummer.';
    // Storno einer nie bezahlten Rechnung: es gibt nichts zu erstatten
    if (r.original_bezahlt_cent === 0) return `Die Rechnung ${r.storno_von} ist damit aufgehoben. Es ist nichts zu zahlen.`;
    // Teilweise bezahlt: erstattet wird nur, was geflossen ist
    if (r.original_bezahlt_cent < -summe.brutto_cent) {
        return `Auf die Rechnung ${r.storno_von} wurden ${euro(r.original_bezahlt_cent)} gezahlt. Dieser Betrag wird Ihnen erstattet.`;
    }
    return 'Der Betrag wird Ihnen erstattet.';
}

function blatt(r, stamm, summe, empfaenger) {
    const { absender } = stamm;
    const kunde = stamm.kunden.find((k) => k.id === r.kunde_id);
    const seite = vorlage('blatt-vorlage');

    fuelle(seite, {
        absenderzeile: `${absender.name} · ${absender.strasse} · ${absender.ort}`,
        empfaenger: empfaenger.name,
        anschrift: empfaenger.anschrift,
        nummer: r.nummer ?? '— (Entwurf)',
        datum: datum(r.datum),
        leistung: `${datum(r.leistung_von)} – ${datum(r.leistung_bis)}`,
        versichertennr: kunde.versichertennr,
        titel: r.storno_von ? `Stornorechnung zu Rechnung ${r.storno_von}` : 'Rechnung',
        kunde: kunde.name,
        zahlung: zahlungstext(r, summe),
        'fuss-name': `${absender.name} · ${absender.email}`,
        'fuss-steuer': `Steuernr. ${absender.steuernummer}`,
        'fuss-bank': `${absender.bank} · IBAN ${absender.iban}`,
    });
    seite.classList.toggle('entwurf', r.status === 'entwurf');
    // Versicherten-Nr. und Leistungsempfänger nur, wenn die Kasse die Rechnung bekommt
    const anKasse = empfaenger.ist_kasse;
    for (const k of seite.querySelectorAll('.versichertennr')) k.hidden = !(anKasse && kunde.versichertennr);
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
