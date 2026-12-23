# Klimaticket-Rechner

Web-App für den iPhone-Home-Bildschirm: Öffi-Fahrten per Button eintragen und vergleichen, ob sich das Klimaticket Ö gegenüber Wien-Ticket, Vorteilscard und Einzeltickets auszahlt.

**Daten:** Alle Fahrten liegen nur im Speicher des jeweiligen Geräts. Es gibt keinen Server, kein Login und keine Statistik. Wer die Adresse öffnet, sieht eine leere App.

**Installation:** Adresse in Safari öffnen, Teilen, „Zum Home-Bildschirm“. Fahrten erst dort eintragen, da Safari und die installierte App getrennt speichern.

**Berechnung:** Ticketkosten seit Gültigkeitsbeginn, linear auf die Laufzeit hochgerechnet, plus Fixpreise der jeweiligen Variante.

**Preisstand Dezember 2026**, in der App änderbar:
[Vorteilscard](https://www.oebb.at/de/tickets-kundenkarten/kundenkarten/vorteilscard.html),
[ÖBB-Relationspreise](https://www.postbus.at/static/tarife/de/relationspreise/index.html),
[Wiener Linien](https://www.wienerlinien.at/tarifanpassung)

Wien – Linz ist mit 43,80 € voreingestellt: ÖBB-Standardticket, 2. Klasse, direkte Strecke, online am Abfahrtstag gekauft, gültig ab 13.12.2026.

Tests: `node --test test/calc.test.js`
