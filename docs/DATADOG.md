# Datadog – LH2GPX Web (US1)

## Aktueller Status seit 21.12.2026

- Nach ausdrücklicher Nutzerfreigabe wurde die US1-Organisation von der abgelaufenen Testphase auf **Free** umgestellt. Die Billing-Seite bestätigte „Your Free plan“, keine Kreditkarte hinterlegt; Product Center: Billable 0, Trial 0, Preview 0. Free: maximal fünf Hosts, ein Tag Metrik-Aufbewahrung, **keine Datadog-Alerts**. Bestehende Alarme sind daher keine verlässliche Benachrichtigung.
- Das Dashboard **LH2GPX Web · Infrastructure & HTTP** wurde über die Datadog-Oberfläche mit der Infrastruktur-JSON-Vorlage importiert, gespeichert und favorisiert. Alle sechs Widgets sind sichtbar. In der Stunde bei Abnahme zeigten beide HTTP-Erfolgsanzeigen 100 %, TLS-Restlaufzeit 84 Tage; Antwortzeit- und Ressourcengraphen lieferten Werte. Momentaufnahme, keine langfristige Verfügbarkeitsaussage.
- Nur zuvor vorhandene Standard-Host- und HTTP-Integrationsmetriken werden visualisiert. Keine neue Instrumentierung, keine neuen Datenerfassungsprodukte, keine neuen Datadog-Alarme. Die bestehenden Agent-/APM-Konfigurationen anderer Dienste wurden nicht geändert. Ob zuvor vorhandene APM-Daten nach dem Tarifwechsel noch verfügbar sind, ist nicht nachgewiesen.
- Für den Dashboard-Import war kein Website-Deployment erforderlich. MCP-Schreibrecht wurde nicht erweitert.

## Nutzerentscheidung: ausschließlich kostenlose Funktionen

Kein RUM, Session Replay, Synthetics, DBM, neue APM-Instrumentierung, Log-Ingestion oder Custom Metrics aktivieren. Vor einem späteren Tarifwechsel ist eine ausdrückliche Nutzerentscheidung erforderlich. Aktueller Tarif ist auf der [Billing-Seite](https://app.datadoghq.com/billing/plan) zu prüfen. Keine personenbezogenen Daten, GPS-Koordinaten, Accountdaten, URL-Parameter, Session-Inhalte oder Rohlogs zusätzlich an Datadog übertragen.

## Importvorlagen

- `deploy/datadog/infrastructure-dashboard.json`: sechs Widgets. **Live eingerichtet**. Bei Wiederherstellung in Datadog US1 ein neues Dashboard erstellen und JSON importieren; keine Zugangsdaten erforderlich im Repository.
- `deploy/datadog/operations-dashboard-existing-apm.json`: zehn Widgets inklusive APM. **Nicht importiert**, nicht als kostenlos garantiert. Nur bei explizit geklärter Tarifberechtigung verwenden.

## Betrieb und Grenzen

1. Free-Tarif, Hostanzahl und eingehende Standardmetriken regelmäßig prüfen.
2. Keine Datadog-Alerts im Free-Tarif einplanen; gegebenenfalls separate lokale Benachrichtigungslösung nach Freigabe prüfen.
3. Fehlende Metrikwerte niemals als Null interpretieren.
4. Die lokale HTTP-Prüfung ist nicht gleichbedeutend mit unabhängigem externem Uptime-Monitoring.

## Historischer Status vor Tarifumstellung am 21.12.2026

- Datadog Agent und Trace Agent auf devroeber aktiv. Die Datadog API liefert aktuelle Standard-Host- und HTTP-Integrationsmetriken sowie bereits vorhandene FastAPI-/PostgreSQL-APM-Metriken für `service:lh2gpx-web1` / `service:lh2gpx-web1-postgres`, `env:prod`.
- Zwei HTTP-Check-Instanzen sind im Datadog-Metrikstrom nachgewiesen: `lh2gpx_public_auth`, `lh2gpx_web1_ready`. Die Konfigurationsdatei ist vorhanden, aber für den Shell-User nicht lesbar. Keine Aussage über die aktuell exakten Prüf-URLs allein daraus ableiten. Separat verifiziert: öffentliche Startseite HTTP 200; interne Readiness auf `127.0.0.1:18761/api/v1/ready` HTTP 200. Die beiden Health-Endpunkte sind öffentlich absichtlich nicht verfügbar.
- Die produktive API-Unit hat die vorhandene UDS-APM-Konfiguration. Der Tracer in `backend/app/apm.py` verwendet statische Routenvorlagen und reduzierte SQL-Ressourcen; keine neuen APM-Änderungen.
- Die vorhandenen zwei Datadog-Alarme filtern den älteren Namen `lh2gpx-web` und `trace.web.request`. Sie decken den aktuellen FastAPI-Service nicht nachweislich ab; unverändert belassen.
- Kein bestehendes LH2GPX-Dashboard, keine zugehörigen Synthetic-Tests und keine RUM-Anwendungen in der überprüften US1-Organisation gefunden.
- Die 10 Dashboard-Definitionen wurden über den Datadog-Widget-Validator geprüft. Der Speicherversuch wurde explizit verweigert: `MCP write is not enabled for org`. Die Vorlagen sind **nicht** live angelegt.
