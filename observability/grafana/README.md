# Grafana: Event-Log

`event-log-dashboard.json` ist das Dashboard der JSON-Events (Plan: `docs/plan/event-log.md`).
In Grafana unter *Dashboards → New → Import* hochladen und die Loki-Datenquelle wählen.

## Aufbewahrung

Jede Zeile trägt `retention` als Attribut (Loki Structured Metadata):

- `standard` (90 Tage)
- `security` (120 Tage): Sicherheits-Events, Anmeldungen, Rechte- und Statusänderungen, abgewiesene
  Zugriffe

In Grafana Cloud stellt man die Aufbewahrung im Stack ein: *Logs → Retention* mit einer Regel für
`{service_name=~"questaria-.*"} | retention="security"` auf 120 Tage, Standard 90 Tage.
Ohne Regel je Stream gilt die Aufbewahrung des Stacks für alles.

## Felder

Eine Event-Zeile liest sich wie ein Satz: `event` (Typ), `actor`, `eventId`, der Gegenstand unter seinem
Namen (`campaign: { id, … }`), `error`, dann `campaign`, `request`, `cause`. Die Typen und ihr Inhalt
stehen im Katalog (`apps/backend/src/core/log/catalog`).

Filterbar ohne Parsen, als Attribute:
- `event_type`, `event_category`, `event_outcome`, `event_id`
- `subject_type`, `subject_id`
- `actor_type`, `actor_id`, `actor_role`
- `campaign_id`, `request_id`, `cause_id`
- `retention`
- einfache Zeilen (technische Hinweise): `msg`, `requestId`, `userId`, `campaignId`, `task`

Der Rest steht im Text der Zeile und ist mit `| json` lesbar.

## Anfragen

Anfragen werden nicht mehr als Zeilen geloggt (nur langsame, `request.slow`). Anzahl, Status und
Latenz je Route kommen aus den OpenTelemetry-Metriken (`http.server.request.duration`, in Prometheus
`http_server_request_duration_seconds_*` mit `http_route` und `http_response_status_code`). Die Panels
nutzen dafür die Datenquelle `prometheus` und den Filter `job=~".*questaria-api"`; heißt der Job im
Stack anders, dort anpassen.
