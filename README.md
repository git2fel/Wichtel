# Wichteln

Eine einfache Wichtel-App für die ganze Familie: große Schrift, wenige Knöpfe, keine Anmeldung.

1. Namen eintragen.
2. Jeder Person ihren eigenen Link schicken (WhatsApp, SMS, Threema …). Dort schreibt sie ihre Wunschliste,
   auch mit Links und bis zu drei Fotos.
3. Auslosen. Paare und frühere Auslosungen werden beachtet.
4. Bescheid sagen. Jede Person sieht über denselben Link ihr Los und die passende Wunschliste.

Jeder kann beliebig viele Wichteln anlegen. Die Startseite zeigt alle, die dieses Gerät kennt, mit ihrem Status.
Wer möchte, verwaltet zu mehreren („Gemeinsam verwalten“).

## Gut zu wissen

- Die Daten liegen verschlüsselt in Firestore. Der Schlüssel steht nur in den Links, hinter dem `#`,
  und wird nie an einen Server geschickt.
- Der Link ist der Zugang: Wer ihn hat, kann ihn öffnen. Admins können alles sehen, auch fremde Lose.
- Geht der Admin-Link verloren, kommt niemand mehr an die Verwaltung. Am besten sich selbst schicken.
- Lassen sich mit wenigen Personen nicht alle früheren Auslosungen beachten, werden die ältesten zuerst ignoriert.

## Eigenen Speicher einrichten

1. Auf <https://console.firebase.google.com> ein Projekt anlegen (Tarif „Spark“, ohne Google Analytics).
2. **Firestore Database** anlegen (nicht Realtime Database): Standort in Europa, Produktionsmodus, ID `(default)`.
3. Im Reiter „Regeln“ den Inhalt von `firestore.rules` veröffentlichen.
4. Die Projekt-ID in `konfig.js` eintragen.

## Entwicklung

Kein Build nötig. Lokal starten: `python3 -m http.server`. Tests: `node --test`.
Veröffentlicht wird über GitHub Pages aus dem Wurzelordner.
