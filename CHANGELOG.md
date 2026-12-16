# Änderungen

## 0.5.1-beta.1 (Entwicklungsstand)
- WebKit-Import: Originaldateien werden vor der Prüfung in 4-MiB-Binärblöcken gespeichert, damit File-Objekte die Datenbank nicht blockieren.
- Importabschluss: sofort sichtbarer Status, gebündelte IndexedDB-Operationen, transaktionsinterne Journalprüfung, Wiederholung bei Tab-Sperre, Rückabwicklung bei Fehlern.
- Intervallindex, räumlicher Aufenthaltsindex, inkrementelle GPS-Linien, GPU-Reliefmesh mit CPU-Fallback, Wrapped als PNG und browserabhängiges Video.
- Deployment-Vorlagen auf tatsächliches Webroot /var/www/lh2gpx korrigiert; CI-geprüfter atomarer Server-Publisher mit Rollback und Timer vorbereitet.

## 0.5.0-beta.1 (Entwicklungsstand)
- Eigenständige Weboberfläche: alte native Produktpräsentation samt Werbung entfernt; 3D-Streckenlabor als separate Seite, historische Links leiten weiter.
- WebGL-Globus, animierte Statistikvisualisierungen, Kalender, Aktivitätsdiagramm, Dark Mode, Kartenfilter.
- Strengere JSON-Validierung, Privatzonen-Segmentprüfung, Zeitintervall-Quellpriorität, Tagesgrenzen, GPS-Web-Lock.
- Sammlungssicherung und Wiederherstellung, optional verschlüsselt, weitere Exportformate.
- Datenbankindizes, Vorschaugeometrien, Syntax-, Kern- und Browserprüfungen, CI.
- Grenzen: keine vollständige aktive Datenbankverschlüsselung, kein weltweites 3D-Terrain mit Texturen, keine vollständige Geräteabnahme oder Veröffentlichung.
