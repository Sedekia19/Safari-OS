# Shared contracts

The authoritative input contracts are Pydantic models in `services/api/app/contracts.py` and the generated OpenAPI document in `docs/openapi.json`. The web read models live in `apps/web/src/types.ts`. Monetary amounts use integer minor units and all journey timestamps include an explicit time zone.

Regenerate the OpenAPI document from the running API after changing contracts. Frontend mutations always use the authenticated API; no UI or model text writes database rows directly.
