-- SAFARI OS migration 001. Generated from app.models; PostgreSQL/Supabase schema.

BEGIN;

CREATE TABLE IF NOT EXISTS schema_versions (version integer PRIMARY KEY, applied_at varchar(40) NOT NULL);


CREATE TABLE destinations (
	name VARCHAR(120) NOT NULL, 
	lat VARCHAR(30) NOT NULL, 
	lng VARCHAR(30) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (name)
)

;


CREATE TABLE organizations (
	name VARCHAR(160) NOT NULL, 
	is_demo BOOLEAN NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id)
)

;


CREATE TABLE webhook_receipts (
	external_id VARCHAR(200) NOT NULL, 
	fingerprint VARCHAR(64) NOT NULL, 
	result JSON NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (external_id)
)

;


CREATE TABLE audit_logs (
	organization_id VARCHAR(36) NOT NULL, 
	actor VARCHAR(120) NOT NULL, 
	action VARCHAR(100) NOT NULL, 
	entity_id VARCHAR(120) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(organization_id) REFERENCES organizations (id)
)

;


CREATE TABLE provider_profiles (
	organization_id VARCHAR(36) NOT NULL, 
	name VARCHAR(160) NOT NULL, 
	destination VARCHAR(80) NOT NULL, 
	phone VARCHAR(24) NOT NULL, 
	category VARCHAR(40) NOT NULL, 
	description TEXT NOT NULL, 
	lat VARCHAR(30) NOT NULL, 
	lng VARCHAR(30) NOT NULL, 
	languages JSON NOT NULL, 
	dietary JSON NOT NULL, 
	accessible BOOLEAN NOT NULL, 
	community_owned BOOLEAN NOT NULL, 
	verified BOOLEAN NOT NULL, 
	is_demo BOOLEAN NOT NULL, 
	available BOOLEAN NOT NULL, 
	capacity INTEGER NOT NULL, 
	reliability INTEGER NOT NULL, 
	language VARCHAR(8) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(organization_id) REFERENCES organizations (id), 
	UNIQUE (phone)
)

;


CREATE TABLE tool_executions (
	organization_id VARCHAR(36) NOT NULL, 
	actor VARCHAR(120) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	summary VARCHAR(200) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(organization_id) REFERENCES organizations (id)
)

;


CREATE TABLE users (
	organization_id VARCHAR(36) NOT NULL, 
	role VARCHAR(32) NOT NULL, 
	display_name VARCHAR(120) NOT NULL, 
	provider_id VARCHAR(36), 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(organization_id) REFERENCES organizations (id)
)

;


CREATE TABLE journeys (
	organization_id VARCHAR(36) NOT NULL, 
	traveler_id VARCHAR(36) NOT NULL, 
	title VARCHAR(180) NOT NULL, 
	destination VARCHAR(80) NOT NULL, 
	date VARCHAR(10) NOT NULL, 
	request TEXT NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	budget_minor BIGINT NOT NULL, 
	group_size INTEGER NOT NULL, 
	status VARCHAR(40) NOT NULL, 
	preferences JSON NOT NULL, 
	start_time VARCHAR(40) NOT NULL, 
	end_time VARCHAR(40) NOT NULL, 
	is_demo BOOLEAN NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(organization_id) REFERENCES organizations (id), 
	FOREIGN KEY(traveler_id) REFERENCES users (id), 
	CONSTRAINT journey_budget_valid CHECK (currency IN ('USD','TZS') AND budget_minor > 0 AND group_size > 0)
)

;


CREATE TABLE provider_availability (
	provider_id VARCHAR(36) NOT NULL, 
	date_from VARCHAR(10) NOT NULL, 
	date_to VARCHAR(10) NOT NULL, 
	start_minute INTEGER NOT NULL, 
	end_minute INTEGER NOT NULL, 
	capacity INTEGER NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id)
)

;


CREATE TABLE provider_services (
	provider_id VARCHAR(36) NOT NULL, 
	title VARCHAR(180) NOT NULL, 
	duration_minutes INTEGER NOT NULL, 
	prices JSON NOT NULL, 
	cancellation_fee_minor BIGINT NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id)
)

;


CREATE TABLE traveler_profiles (
	user_id VARCHAR(36) NOT NULL, 
	language VARCHAR(8) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id)
)

;


CREATE TABLE trusted_contacts (
	traveler_id VARCHAR(36) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	phone VARCHAR(24) NOT NULL, 
	consent BOOLEAN NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(traveler_id) REFERENCES users (id)
)

;


CREATE TABLE ussd_sessions (
	session_id VARCHAR(120) NOT NULL, 
	provider_id VARCHAR(36) NOT NULL, 
	text VARCHAR(300) NOT NULL, 
	language VARCHAR(8) NOT NULL, 
	booking_ids JSON NOT NULL, 
	response TEXT NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (session_id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id)
)

;


CREATE TABLE agent_runs (
	organization_id VARCHAR(36) NOT NULL, 
	journey_id VARCHAR(36), 
	kind VARCHAR(60) NOT NULL, 
	title VARCHAR(180) NOT NULL, 
	detail TEXT NOT NULL, 
	actor VARCHAR(120) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(organization_id) REFERENCES organizations (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id)
)

;


CREATE TABLE conversations (
	journey_id VARCHAR(36) NOT NULL, 
	provider_id VARCHAR(36) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id)
)

;


CREATE TABLE itinerary_activities (
	journey_id VARCHAR(36) NOT NULL, 
	provider_id VARCHAR(36) NOT NULL, 
	service_id VARCHAR(36) NOT NULL, 
	title VARCHAR(180) NOT NULL, 
	position INTEGER NOT NULL, 
	category VARCHAR(40) NOT NULL, 
	start_time VARCHAR(40) NOT NULL, 
	end_time VARCHAR(40) NOT NULL, 
	cost_minor BIGINT NOT NULL, 
	status VARCHAR(40) NOT NULL, 
	explanation TEXT NOT NULL, 
	transfer_minutes INTEGER NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (journey_id, position), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id), 
	FOREIGN KEY(service_id) REFERENCES provider_services (id)
)

;


CREATE TABLE notifications (
	user_id VARCHAR(36) NOT NULL, 
	journey_id VARCHAR(36), 
	text TEXT NOT NULL, 
	read BOOLEAN NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id)
)

;


CREATE TABLE safety_incidents (
	traveler_id VARCHAR(36) NOT NULL, 
	journey_id VARCHAR(36), 
	status VARCHAR(30) NOT NULL, 
	message TEXT NOT NULL, 
	location JSON, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(traveler_id) REFERENCES users (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id)
)

;


CREATE TABLE activity_dependencies (
	activity_id VARCHAR(36) NOT NULL, 
	depends_on_id VARCHAR(36) NOT NULL, 
	minimum_gap_minutes INTEGER NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (activity_id, depends_on_id), 
	FOREIGN KEY(activity_id) REFERENCES itinerary_activities (id), 
	FOREIGN KEY(depends_on_id) REFERENCES itinerary_activities (id)
)

;


CREATE TABLE booking_requests (
	reference VARCHAR(20) NOT NULL, 
	journey_id VARCHAR(36) NOT NULL, 
	activity_id VARCHAR(36) NOT NULL, 
	provider_id VARCHAR(36) NOT NULL, 
	status VARCHAR(40) NOT NULL, 
	cost_minor BIGINT NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	start_time VARCHAR(40) NOT NULL, 
	end_time VARCHAR(40) NOT NULL, 
	group_size INTEGER NOT NULL, 
	sms_authorized BOOLEAN NOT NULL, 
	recovery_id VARCHAR(36), 
	updated_at VARCHAR(40) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (reference), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id), 
	FOREIGN KEY(activity_id) REFERENCES itinerary_activities (id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id), 
	CONSTRAINT booking_status_valid CHECK (status IN ('DRAFT','REQUESTED','PENDING_PROVIDER','CONFIRMED','DECLINED','EXPIRED','CANCELLATION_REQUESTED','CANCELED','COMPLETED','FAILED')), 
	CONSTRAINT booking_money_capacity_valid CHECK (cost_minor >= 0 AND group_size > 0)
)

;


CREATE TABLE messages (
	conversation_id VARCHAR(36) NOT NULL, 
	sender_id VARCHAR(36) NOT NULL, 
	original TEXT NOT NULL, 
	translated TEXT, 
	language VARCHAR(8) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(conversation_id) REFERENCES conversations (id), 
	FOREIGN KEY(sender_id) REFERENCES users (id)
)

;


CREATE TABLE booking_events (
	booking_id VARCHAR(36) NOT NULL, 
	old_status VARCHAR(40) NOT NULL, 
	new_status VARCHAR(40) NOT NULL, 
	actor VARCHAR(120) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(booking_id) REFERENCES booking_requests (id)
)

;


CREATE TABLE communication_events (
	organization_id VARCHAR(36) NOT NULL, 
	journey_id VARCHAR(36), 
	booking_id VARCHAR(36), 
	provider_id VARCHAR(36), 
	direction VARCHAR(16) NOT NULL, 
	channel VARCHAR(20) NOT NULL, 
	mode VARCHAR(20) NOT NULL, 
	status VARCHAR(40) NOT NULL, 
	text TEXT NOT NULL, 
	recipient VARCHAR(24) NOT NULL, 
	external_id VARCHAR(180), 
	error VARCHAR(200), 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(organization_id) REFERENCES organizations (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id), 
	FOREIGN KEY(booking_id) REFERENCES booking_requests (id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id)
)

;


CREATE TABLE disruptions (
	journey_id VARCHAR(36) NOT NULL, 
	activity_id VARCHAR(36) NOT NULL, 
	booking_id VARCHAR(36) NOT NULL, 
	reason TEXT NOT NULL, 
	status VARCHAR(40) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id), 
	FOREIGN KEY(activity_id) REFERENCES itinerary_activities (id), 
	UNIQUE (booking_id), 
	FOREIGN KEY(booking_id) REFERENCES booking_requests (id)
)

;


CREATE TABLE payments (
	journey_id VARCHAR(36) NOT NULL, 
	booking_id VARCHAR(36) NOT NULL, 
	amount_minor BIGINT NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	mode VARCHAR(20) NOT NULL, 
	reference VARCHAR(80) NOT NULL, 
	idempotency_key VARCHAR(120) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id), 
	FOREIGN KEY(booking_id) REFERENCES booking_requests (id), 
	UNIQUE (reference), 
	UNIQUE (idempotency_key), 
	CONSTRAINT payment_nonnegative CHECK (amount_minor >= 0)
)

;


CREATE TABLE impact_records (
	payment_id VARCHAR(36) NOT NULL, 
	provider_id VARCHAR(36) NOT NULL, 
	journey_id VARCHAR(36) NOT NULL, 
	amount_minor BIGINT NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	is_demo BOOLEAN NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (payment_id), 
	FOREIGN KEY(payment_id) REFERENCES payments (id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id)
)

;


CREATE TABLE recovery_plans (
	journey_id VARCHAR(36) NOT NULL, 
	activity_id VARCHAR(36) NOT NULL, 
	disruption_id VARCHAR(36) NOT NULL, 
	status VARCHAR(50) NOT NULL, 
	reason TEXT NOT NULL, 
	affected_activity_ids JSON NOT NULL, 
	selected_provider_id VARCHAR(36), 
	original JSON NOT NULL, 
	recovered_at VARCHAR(40), 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(journey_id) REFERENCES journeys (id), 
	FOREIGN KEY(activity_id) REFERENCES itinerary_activities (id), 
	UNIQUE (disruption_id), 
	FOREIGN KEY(disruption_id) REFERENCES disruptions (id)
)

;


CREATE TABLE refunds (
	payment_id VARCHAR(36) NOT NULL, 
	amount_minor BIGINT NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(payment_id) REFERENCES payments (id)
)

;


CREATE TABLE approval_requests (
	recovery_id VARCHAR(36) NOT NULL, 
	traveler_id VARCHAR(36) NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	decided_at VARCHAR(40), 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (recovery_id), 
	FOREIGN KEY(recovery_id) REFERENCES recovery_plans (id), 
	FOREIGN KEY(traveler_id) REFERENCES users (id)
)

;


CREATE TABLE recovery_options (
	recovery_id VARCHAR(36) NOT NULL, 
	provider_id VARCHAR(36) NOT NULL, 
	service_id VARCHAR(36) NOT NULL, 
	detail JSON NOT NULL, 
	score INTEGER NOT NULL, 
	id VARCHAR(36) NOT NULL, 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(recovery_id) REFERENCES recovery_plans (id), 
	FOREIGN KEY(provider_id) REFERENCES provider_profiles (id), 
	FOREIGN KEY(service_id) REFERENCES provider_services (id)
)

;

CREATE INDEX ix_audit_logs_organization_id ON audit_logs (organization_id);

CREATE INDEX ix_provider_profiles_organization_id ON provider_profiles (organization_id);

CREATE INDEX ix_provider_profiles_destination ON provider_profiles (destination);

CREATE INDEX ix_tool_executions_organization_id ON tool_executions (organization_id);

CREATE INDEX ix_users_organization_id ON users (organization_id);

CREATE INDEX ix_journeys_organization_id ON journeys (organization_id);

CREATE INDEX ix_journeys_traveler_id ON journeys (traveler_id);

CREATE INDEX ix_provider_availability_provider_id ON provider_availability (provider_id);

CREATE INDEX ix_provider_services_provider_id ON provider_services (provider_id);

CREATE INDEX ix_trusted_contacts_traveler_id ON trusted_contacts (traveler_id);

CREATE INDEX ix_agent_runs_organization_id ON agent_runs (organization_id);

CREATE INDEX ix_agent_runs_journey_id ON agent_runs (journey_id);

CREATE INDEX ix_conversations_journey_id ON conversations (journey_id);

CREATE INDEX ix_itinerary_activities_journey_id ON itinerary_activities (journey_id);

CREATE INDEX ix_itinerary_activities_provider_id ON itinerary_activities (provider_id);

CREATE INDEX ix_notifications_user_id ON notifications (user_id);

CREATE INDEX ix_safety_incidents_traveler_id ON safety_incidents (traveler_id);

CREATE INDEX ix_activity_dependencies_depends_on_id ON activity_dependencies (depends_on_id);

CREATE INDEX ix_activity_dependencies_activity_id ON activity_dependencies (activity_id);

CREATE INDEX ix_booking_requests_start_time ON booking_requests (start_time);

CREATE INDEX ix_booking_requests_provider_id ON booking_requests (provider_id);

CREATE INDEX ix_booking_requests_journey_id ON booking_requests (journey_id);

CREATE INDEX ix_booking_requests_end_time ON booking_requests (end_time);

CREATE INDEX booking_provider_window ON booking_requests (provider_id, status, start_time, end_time);

CREATE INDEX ix_booking_requests_activity_id ON booking_requests (activity_id);

CREATE INDEX ix_messages_conversation_id ON messages (conversation_id);

CREATE INDEX ix_booking_events_booking_id ON booking_events (booking_id);

CREATE INDEX ix_communication_events_organization_id ON communication_events (organization_id);

CREATE INDEX ix_communication_events_external_id ON communication_events (external_id);

CREATE INDEX ix_disruptions_journey_id ON disruptions (journey_id);

CREATE INDEX ix_payments_journey_id ON payments (journey_id);

CREATE INDEX ix_impact_records_journey_id ON impact_records (journey_id);

CREATE INDEX ix_recovery_plans_journey_id ON recovery_plans (journey_id);

CREATE INDEX ix_recovery_options_recovery_id ON recovery_options (recovery_id);

INSERT INTO schema_versions (version,applied_at) VALUES (1,CURRENT_TIMESTAMP::text) ON CONFLICT DO NOTHING;

COMMIT;