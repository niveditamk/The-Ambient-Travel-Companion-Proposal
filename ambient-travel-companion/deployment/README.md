# Deployment

Run the production-style local stack from the repository root:

```sh
docker compose -f deployment/docker/compose.yml up --build
```

The dashboard is available on `http://localhost:8080`; the API is available on `http://localhost:3001/api/health`. The SQLite database persists in the `atc-data` Docker volume. Prometheus scrape configuration is in `deployment/monitoring/prometheus.yml`.
