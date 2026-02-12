# Local Docker Runbook

## Start full local stack

```bash
docker compose up --build
```

Services:
- App: http://localhost:3000
- Postgres: localhost:54322
- Redis: localhost:6379

## Stop stack

```bash
docker compose down
```

## Stop and remove volumes

```bash
docker compose down -v
```

## Notes

- Clerk keys in compose are mock placeholders. Replace with real values for auth flows.
- Postgres credentials are local defaults for development only.
- GitHub app values in compose are placeholders. Replace before testing webhook signature verification.

## Run Integration Tests With Containers

```bash
RUN_CONTAINER_TESTS=1 pnpm run test:integration
```
