# Phase 1 · Sicherheit, Freigaben und Betrieb

Entwicklungsstand vom 20.12.2026 auf Basis von `e55e3eb`. Die zwölf Pakete aus [PR 110](https://github.com/dev-roeber/LH2GPX_Webseite/pull/110) bleiben separat. Dieses Dokument beschreibt den Funktionsumfang des Branches. Den Betriebsstand belegen Release-ID und Abnahmeprotokoll.

- **R01** prüft ID-Tokens von Google und Apple über die Signaturschlüssel des jeweiligen Anbieters, Aussteller, Client-ID, Zeitgrenzen, Nonce und Browserbindung. Eine übereinstimmende E-Mail verknüpft keine Konten. Zum Verknüpfen im Konto ist eine höchstens fünf Minuten alte, weiterhin gültige Sitzung erforderlich. Passwortänderungen beenden andere Sitzungen. Die Checkliste berücksichtigt bestätigte Adressen, Passkeys und unabhängige Anmeldewege. Mailversand, Verifizierung per Link, E-Mail-Wechsel mit Bestätigung, Passwort-Reset und Login-Mails sind auf Wunsch verschoben.
- **R08** bietet auf der Freigabenseite eine private Vorschau im öffentlichen Renderer, Tages- und Zeitraumauswahl pro Strecke sowie optionale Passwörter. Bei veränderten Vorschaudaten verlangt die API eine erneute Prüfung. Die Datenbank speichert für geschützte Links nur einen mit scrypt aus Linktoken und Passwort abgeleiteten Suchwert. Bestehende Links bleiben nutzbar. Neue Privatzonen widerrufen alle Streckenlinks des Kontos. Zahlenbasierte Jahresberichte bleiben verfügbar. Der Export ergänzt Profil- und Anmeldeinformationen anhand einer Positivliste.
- **R12** erweitert den PostGIS-Test um Dump, Restore, vollständige Versionsprüfung und wiederholte Prüfungen für Administration, Freigaben, Sync und Deduplizierung. Der Test arbeitet ausschließlich mit synthetischen Daten. Das Datenbankschema bleibt auf Version 026.

## Abnahme und Rollback

Vor der Freigabe den vollständigen Backend- und Web-Workflow auf derselben Revision prüfen. Mit isolierter Datenbank `deploy/web1-smoke.sh` ausführen. Google und Apple mit Testkonten einschließlich Verknüpfung sowie Passkey-Anmeldung auf unterstützten Geräten prüfen. Produktive Backups, Aufbewahrung und Wiederanlauf separat abnehmen. Branch-Schutz erfordert eine eigene Freigabe.

Backend und Website gemeinsam versionieren. Beim Zurückrollen zuerst die vorherige Website wiederherstellen und dann das kompatible API-Image. Geschützte Links bleiben mit dem alten Backend unzugänglich. Vor dem Wechsel begonnene Anmeldungen gegebenenfalls neu starten. Abweichungen zwischen Live-Dateien, Units und geprüften Revisionen vor der Aktivierung klären.
