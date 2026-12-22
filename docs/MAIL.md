# E-Mail-Versand einrichten (Passwort zurücksetzen)

Der Code ist fertig und bleibt aus, bis ein vollständiger Mail-Zugang hinterlegt ist. Dann meldet `/auth/providers` `"reset": true`, und „Passwort vergessen?“ auf der Anmeldeseite bietet den Link an.

Der Server kann nicht selbst zustellen: Port 25 nach außen ist gesperrt (geprüft am 22.12.2026), und `devroeber.de` hat weder MX noch SPF. Es braucht einen SMTP-Zugang mit Anmeldung, zum Beispiel ein Postfach beim Domain-Anbieter oder einen Mail-Dienst.

1. Absender anlegen, zum Beispiel `noreply@devroeber.de`. SPF und DKIM nach Vorgabe des Anbieters setzen, sonst landen die Mails im Spam.
2. Auf dem Server eine JSON-Datei mit Modus 0600 anlegen, nie im Repository:

   ```json
   {"host": "smtp.example.org", "port": 587, "security": "starttls",
    "username": "noreply@example.org", "password": "…", "from": "LH2GPX <noreply@example.org>"}
   ```

   `security` ist `starttls` (587) oder `tls` (465). Unverschlüsselt geht nicht.
3. Datei in den API-Container einbinden (`Volume=…:ro`) und `Environment=LH2GPX_SMTP_CONFIG=/pfad/im/container.json` setzen, dann den API-Dienst neu starten.
4. Prüfen: `/auth/providers` zeigt `"reset": true`, Link an ein eigenes Konto anfordern, Passwort setzen, denselben Link noch einmal öffnen (muss abgelehnt werden).
5. In der Datenschutzerklärung den Mail-Anbieter ergänzen.

Ausschalten: Umgebungsvariable entfernen und den Dienst neu starten.
