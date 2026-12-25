# Wichteln

Eine einfache Wichtel-App für die ganze Familie: große Schrift, wenige Knöpfe, keine Anmeldung.

1. Namen eintragen
2. Wer sich nicht gegenseitig ziehen soll (freiwillig, z. B. Ehepaare)
3. Datum und Höchstbetrag (freiwillig), dann auslosen
4. Jedem sein Los per WhatsApp oder SMS schicken, oder direkt am eigenen Handy zeigen

Wer ein Los bekommt, tippt nur auf den Link und dann auf „Los öffnen“.
Einen Wunsch kann man von dort aus in die Familiengruppe schicken.

## Ins Internet stellen (GitHub Pages)

Unter *Settings → Pages* bei *Branch* den gewünschten Branch und `/ (root)` auswählen und speichern.
Bei einem kostenlosen GitHub-Konto muss das Repository dafür öffentlich sein.

## Gut zu wissen

- Es gibt keinen Server und keine Datenbank. Die Runde liegt nur im Browser der Person, die sie organisiert;
  wird dort der Verlauf samt Websitedaten gelöscht, ist sie weg. Bereits verschickte Lose funktionieren weiter.
- Das Los steckt im Link selbst, hinter dem `#`. Es ist nicht lesbar, aber auch nicht verschlüsselt:
  Wer den Link eines anderen öffnet, sieht dessen Los.
- Nach einer neuen Auslosung zeigen alte Links weiterhin das alte Los.

## Entwicklung

Kein Build nötig. Lokal starten: `python3 -m http.server`. Tests: `node --test`.
