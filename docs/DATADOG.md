# Datadog – LH2GPX Web (US1)

## Status 21.12.2026

- Datadog Agent und Trace Agent auf devroeber aktiv. Die Datadog API liefert aktuelle Standard-Host- und HTTP-Integrationsmetriken sowie bereits vorhandene FastAPI-/PostgreSQL-APM-Metriken für `service:lh2gpx-web1` / `service:lh2gpx-web1-postgres`, `env:prod`.
- Zwei HTTP-Check-Instanzen sind im Datadog-Metrikstrom nachgewiesen: `lh2gpx_public_auth`, `lh2gpx_web1_ready`. Die Konfigurationsdatei ist vorhanden, aber für den Shell-User nicht lesbar. Keine Aussage über die aktuell exakten Prüf-URLs allein daraus ableiten. Separat verifiziert: öffentliche Startseite HTTP 200; interne Readiness auf `127.0.0.1:18761/api/v1/ready` HTTP 200. Die beiden Health-Endpunkte sind öffentlich absichtlich nicht verfügbar.
- Die produktive API-Unit hat die vorhandene UDS-APM-Konfiguration. Der Tracer in `backend/app/apm.py` verwendet statische Routenvorlagen und reduzierte SQL-Ressourcen; keine neuen APM-Änderungen.
- Die vorhandenen zwei Datadog-Alarme filtern den älteren Namen `lh2gpx-web` und `trace.web.request`. Sie decken den aktuellen FastAPI-Service nicht nachweislich ab; unverändert belassen.
- Kein bestehendes LH2GPX-Dashboard, keine zugehörigen Synthetic-Tests und keine RUM-Anwendungen in der überprüften US1-Organisation gefunden.
- Die 10 Dashboard-Definitionen wurden über den Datadog-Widget-Validator geprüft. Der Speicherversuch wurde explizit verweigert: `MCP write is not enabled for org`. Die Vorlagen sind **nicht** live angelegt.

## Nutzerentscheidung: keine kostenpflichtigen Zusatzprodukte

Nur kostenlose Funktionen einrichten. Kein RUM, Session Replay, Synthetics, DBM, neue APM-Instrumentierung, Log-Ingestion oder Custom Metrics aktivieren, solange der Tarif und eine kostenfreie Nutzung nicht eindeutig bestätigt sind. Bereits laufendes APM kann kostenpflichtig sein; keine bestehende Agent-Konfiguration oder globale Instrumentierung ungefragt abschalten. Der Billable-Summary-API-Aufruf lieferte eine leere Liste (kein Nachweis eines kostenlosen Tarifs oder einer Nullrechnung). Maßgeblich ist die Organisations-/Billing-Ansicht im [Datadog-US1-Konto](https://app.datadoghq.com/), siehe auch [Preise](https://www.datadoghq.com/pricing/).

## Importvorlagen

- `deploy/datadog/infrastructure-dashboard.json`: sechs Widgets, nur bereits vorhandene Host- und HTTP-Metriken, keine zusätzlichen Datenerfassungsprodukte. Zuerst diese Vorlage verwenden, falls das Konto eigene Dashboards ohne Mehrkosten zulässt.
- `deploy/datadog/operations-dashboard-existing-apm.json`: zehn Widgets inklusive bereits vorhandener APM-Metriken. Nur verwenden, wenn das bestehende APM tariflich geklärt ist. Import aktiviert keine Instrumentierung.

In Datadog US1 unter Dashboards ein neues Dashboard erstellen und JSON importieren, sofern die Konto-UI dies anbietet. Alternativ die belegten Widget-Definitionen über eine autorisierte Schreibschnittstelle anlegen. Nicht anlegen, wenn dadurch ein kostenpflichtiger Tarif aktiviert werden müsste. Keine Tokens/Account-IDs im Repository hinterlegen. Keine Änderungen an der laufenden LH2GPX-Anwendung notwendig.

## Abnahme vor Abschluss

1. Tarif und Billing prüfen; separate aktuelle APM-Kosten klären.
2. Dashboard speichern und verifizieren, dass die beiden HTTP-Instanzen und der Host die erwarteten Daten liefern.
3. Sofern ohne Mehrkosten möglich, die alten Monitore nach Prüfung auf die korrekte Service-/Metrik-Kombination ausrichten oder passende HTTP-Check-Alarme anlegen. Keine alten Alarme löschen, bevor deren Zweck geklärt ist.
4. Keine externen Browser-Telemetriedaten, GPS-Koordinaten, Accountdaten, URL-Parameter, Session-Inhalte oder Rohlogs an Datadog übertragen.

Die lokale HTTP-Prüfung ist nicht gleichbedeutend mit unabhängigem externem Uptime-Monitoring. Fehlende Metrikwerte niemals als 0 interpretieren.
