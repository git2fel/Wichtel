# Wichteln

Eine einfache Wichtel-App für die ganze Familie: große Schrift, wenige Knöpfe, keine Anmeldung.

1. Namen eintragen oder alle einladen, ihre Wunschliste zu schicken
2. Wer sich nicht gegenseitig ziehen soll (freiwillig, z. B. Ehepaare)
3. Datum und Höchstbetrag (freiwillig), dann auslosen
4. Jedem sein Los per WhatsApp, SMS, Threema oder einer anderen App schicken, oder direkt am eigenen Handy zeigen

Wer ein Los bekommt, tippt nur auf den Link und dann auf „Los öffnen“.
Dort steht auch die Wunschliste der gezogenen Person.

**Wunschlisten:** Freitext, Links und Hobbys zum Antippen. Die fertige Liste geht per WhatsApp oder SMS
an die Organisation zurück; ein Tipp auf den Link übernimmt sie. Listen kann man auch für andere eintragen.

**Frühere Auslosungen** merkt sich das Gerät und vermeidet Wiederholungen. Ältere lassen sich von Hand eintragen.
Geht es mit wenigen Personen nicht auf, werden die ältesten zuerst ignoriert.

## Ins Internet stellen (GitHub Pages)

Unter *Settings → Pages* bei *Branch* den gewünschten Branch und `/ (root)` auswählen und speichern.
Bei einem kostenlosen GitHub-Konto muss das Repository dafür öffentlich sein.

## Gut zu wissen

- Die Runde lässt sich mit „Auf ein anderes Handy übergeben“ per Link weitergeben. Das ist eine Kopie, kein laufender Abgleich.
- Es gibt keinen Server und keine Datenbank. Die Runde liegt nur im Browser der Person, die sie organisiert;
  wird dort der Verlauf samt Websitedaten gelöscht, ist sie weg. Bereits verschickte Lose funktionieren weiter.
- Das Los steckt im Link selbst, hinter dem `#`. Es ist nicht lesbar, aber auch nicht verschlüsselt:
  Wer den Link eines anderen öffnet, sieht dessen Los.
- Nach einer neuen Auslosung zeigen alte Links weiterhin das alte Los.

## Entwicklung

Kein Build nötig. Lokal starten: `python3 -m http.server`. Tests: `node --test`.

## Online-Version (Ordner `neu/`, noch nicht eingerichtet)

Jede Person bekommt einen eigenen Link für Wunschliste und Los, mehrere Admins können gemeinsam verwalten.
Die Daten liegen verschlüsselt in Firestore; der Schlüssel steht nur in den Links. Wer einen Admin-Link hat, kann alles sehen.

Einrichten:

1. Auf <https://console.firebase.google.com> ein Projekt anlegen (ohne Google Analytics, Tarif „Spark“).
2. Firestore Database anlegen: Standort in Europa, Produktionsmodus, Datenbank-ID `(default)`.
3. Im Reiter „Regeln“ den Inhalt von `firestore.rules` einfügen und veröffentlichen.
4. Die Projekt-ID in `neu/konfig.js` eintragen.
