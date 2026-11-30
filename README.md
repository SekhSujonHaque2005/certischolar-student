# CertiScholar Student Portal

Role-scoped frontend application for **Enrolled Student** in the CertiScholar platform.
Governed by **CS-SRS-002 v3.2** and the Master Product Design Specification.

## Local Development
```bash
bun install
bun dev
```
Runs on: `http://localhost:3001`

The workspace reads Core through the Vite proxy at `http://127.0.0.1:8000` by default. To use another local Core instance, set `CERTISCHOLAR_CORE_DEV_ORIGIN` before starting Vite.

For a connected deployment, configure `VITE_AUTH_PORTAL_URL` for the HTTPS identity gateway and `VITE_CORE_API_URL` for the HTTPS Core API, or route `/api/v1/` to Core on the portal origin. Register the portal origin with Auth and Core. Browser sessions exchange their gateway cookie for a short-lived Core assertion. The assertion stays in memory.

This repository includes its own generated workspace and role-specific API contract. It builds independently with `bun run build`. In the master workspace, regenerate the checked-in source by running `python scripts/portals/sync.py` with PyYAML and Node available.
