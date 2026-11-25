-- Upgrade existing PostgreSQL monetary columns to 64-bit integer minor units.
BEGIN;
ALTER TABLE journeys ALTER COLUMN budget_minor TYPE BIGINT;
ALTER TABLE provider_services ALTER COLUMN cancellation_fee_minor TYPE BIGINT;
ALTER TABLE itinerary_activities ALTER COLUMN cost_minor TYPE BIGINT;
ALTER TABLE booking_requests ALTER COLUMN cost_minor TYPE BIGINT;
ALTER TABLE payments ALTER COLUMN amount_minor TYPE BIGINT;
ALTER TABLE refunds ALTER COLUMN amount_minor TYPE BIGINT;
ALTER TABLE impact_records ALTER COLUMN amount_minor TYPE BIGINT;
INSERT INTO schema_versions(version,applied_at) VALUES(3,CURRENT_TIMESTAMP::text) ON CONFLICT DO NOTHING;
COMMIT;
