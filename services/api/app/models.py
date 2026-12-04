"""Normalized domain records; JSON holds immutable decisions and provider attributes."""
from sqlalchemy import JSON, BigInteger, Boolean, ForeignKey, Integer, String, Text, UniqueConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base, uid, now


class Record:
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    created_at: Mapped[str] = mapped_column(String(40), default=now)


class Organization(Record, Base):
    __tablename__ = 'organizations'
    name: Mapped[str] = mapped_column(String(160))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)


class User(Record, Base):
    __tablename__ = 'users'
    organization_id: Mapped[str] = mapped_column(ForeignKey('organizations.id'), index=True)
    role: Mapped[str] = mapped_column(String(32))
    display_name: Mapped[str] = mapped_column(String(120))
    provider_id: Mapped[str | None] = mapped_column(String(36), nullable=True)


class UserCredential(Record, Base):
    __tablename__ = 'user_credentials'
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'), unique=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(300))


class LoginSession(Record, Base):
    __tablename__ = 'login_sessions'
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[str] = mapped_column(String(40))


class TravelerProfile(Record, Base):
    __tablename__ = 'traveler_profiles'
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'), unique=True)
    language: Mapped[str] = mapped_column(String(8), default='en')


class Destination(Record, Base):
    __tablename__ = 'destinations'
    name: Mapped[str] = mapped_column(String(120), unique=True)
    lat: Mapped[str] = mapped_column(String(30))
    lng: Mapped[str] = mapped_column(String(30))


class Provider(Record, Base):
    __tablename__ = 'provider_profiles'
    organization_id: Mapped[str] = mapped_column(ForeignKey('organizations.id'), index=True)
    name: Mapped[str] = mapped_column(String(160))
    destination: Mapped[str] = mapped_column(String(80), index=True)
    phone: Mapped[str] = mapped_column(String(24), unique=True)
    category: Mapped[str] = mapped_column(String(40))
    description: Mapped[str] = mapped_column(Text)
    lat: Mapped[str] = mapped_column(String(30))
    lng: Mapped[str] = mapped_column(String(30))
    languages: Mapped[list] = mapped_column(JSON, default=list)
    dietary: Mapped[list] = mapped_column(JSON, default=list)
    accessible: Mapped[bool] = mapped_column(Boolean, default=False)
    community_owned: Mapped[bool] = mapped_column(Boolean, default=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)
    available: Mapped[bool] = mapped_column(Boolean, default=True)
    capacity: Mapped[int] = mapped_column(Integer, default=6)
    reliability: Mapped[int] = mapped_column(Integer, default=90)
    language: Mapped[str] = mapped_column(String(8), default='en')


class Service(Record, Base):
    __tablename__ = 'provider_services'
    provider_id: Mapped[str] = mapped_column(ForeignKey('provider_profiles.id'), index=True)
    title: Mapped[str] = mapped_column(String(180))
    duration_minutes: Mapped[int] = mapped_column(Integer)
    prices: Mapped[dict] = mapped_column(JSON)
    cancellation_fee_minor: Mapped[int] = mapped_column(BigInteger, default=0)


class Availability(Record, Base):
    __tablename__ = 'provider_availability'
    provider_id: Mapped[str] = mapped_column(ForeignKey('provider_profiles.id'), index=True)
    date_from: Mapped[str] = mapped_column(String(10))
    date_to: Mapped[str] = mapped_column(String(10))
    start_minute: Mapped[int] = mapped_column(Integer, default=480)
    end_minute: Mapped[int] = mapped_column(Integer, default=1140)
    capacity: Mapped[int] = mapped_column(Integer, default=6)


class Journey(Record, Base):
    __tablename__ = 'journeys'
    organization_id: Mapped[str] = mapped_column(ForeignKey('organizations.id'), index=True)
    traveler_id: Mapped[str] = mapped_column(ForeignKey('users.id'), index=True)
    title: Mapped[str] = mapped_column(String(180))
    destination: Mapped[str] = mapped_column(String(80))
    date: Mapped[str] = mapped_column(String(10))
    request: Mapped[str] = mapped_column(Text)
    currency: Mapped[str] = mapped_column(String(3))
    budget_minor: Mapped[int] = mapped_column(BigInteger)
    group_size: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(40), default='PLANNED')
    preferences: Mapped[dict] = mapped_column(JSON)
    start_time: Mapped[str] = mapped_column(String(40))
    end_time: Mapped[str] = mapped_column(String(40))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)


class Activity(Record, Base):
    __tablename__ = 'itinerary_activities'
    journey_id: Mapped[str] = mapped_column(ForeignKey('journeys.id'), index=True)
    provider_id: Mapped[str] = mapped_column(ForeignKey('provider_profiles.id'), index=True)
    service_id: Mapped[str] = mapped_column(ForeignKey('provider_services.id'))
    title: Mapped[str] = mapped_column(String(180))
    position: Mapped[int] = mapped_column(Integer)
    category: Mapped[str] = mapped_column(String(40))
    start_time: Mapped[str] = mapped_column(String(40))
    end_time: Mapped[str] = mapped_column(String(40))
    cost_minor: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(40), default='DRAFT')
    explanation: Mapped[str] = mapped_column(Text)
    transfer_minutes: Mapped[int] = mapped_column(Integer, default=15)
    __table_args__ = (UniqueConstraint('journey_id', 'position'),)


class Dependency(Record, Base):
    __tablename__ = 'activity_dependencies'
    activity_id: Mapped[str] = mapped_column(ForeignKey('itinerary_activities.id'), index=True)
    depends_on_id: Mapped[str] = mapped_column(ForeignKey('itinerary_activities.id'), index=True)
    minimum_gap_minutes: Mapped[int] = mapped_column(Integer, default=15)
    __table_args__ = (UniqueConstraint('activity_id', 'depends_on_id'),)


class Booking(Record, Base):
    __tablename__ = 'booking_requests'
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    journey_id: Mapped[str] = mapped_column(ForeignKey('journeys.id'), index=True)
    activity_id: Mapped[str] = mapped_column(ForeignKey('itinerary_activities.id'), index=True)
    provider_id: Mapped[str] = mapped_column(ForeignKey('provider_profiles.id'), index=True)
    status: Mapped[str] = mapped_column(String(40), default='DRAFT')
    cost_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    start_time: Mapped[str] = mapped_column(String(40), index=True)
    end_time: Mapped[str] = mapped_column(String(40), index=True)
    group_size: Mapped[int] = mapped_column(Integer, default=1)
    sms_authorized: Mapped[bool] = mapped_column(Boolean, default=False)
    recovery_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=now)
    __table_args__ = (Index('booking_provider_window', 'provider_id', 'status', 'start_time', 'end_time'),)


class BookingEvent(Record, Base):
    __tablename__ = 'booking_events'
    booking_id: Mapped[str] = mapped_column(ForeignKey('booking_requests.id'), index=True)
    old_status: Mapped[str] = mapped_column(String(40))
    new_status: Mapped[str] = mapped_column(String(40))
    actor: Mapped[str] = mapped_column(String(120))


class Disruption(Record, Base):
    __tablename__ = 'disruptions'
    journey_id: Mapped[str] = mapped_column(ForeignKey('journeys.id'), index=True)
    activity_id: Mapped[str] = mapped_column(ForeignKey('itinerary_activities.id'))
    booking_id: Mapped[str] = mapped_column(ForeignKey('booking_requests.id'), unique=True)
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(40), default='OPEN')


class Recovery(Record, Base):
    __tablename__ = 'recovery_plans'
    journey_id: Mapped[str] = mapped_column(ForeignKey('journeys.id'), index=True)
    activity_id: Mapped[str] = mapped_column(ForeignKey('itinerary_activities.id'))
    disruption_id: Mapped[str] = mapped_column(ForeignKey('disruptions.id'), unique=True)
    status: Mapped[str] = mapped_column(String(50))
    reason: Mapped[str] = mapped_column(Text)
    affected_activity_ids: Mapped[list] = mapped_column(JSON)
    selected_provider_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    original: Mapped[dict] = mapped_column(JSON)
    recovered_at: Mapped[str | None] = mapped_column(String(40), nullable=True)


class RecoveryOption(Record, Base):
    __tablename__ = 'recovery_options'
    recovery_id: Mapped[str] = mapped_column(ForeignKey('recovery_plans.id'), index=True)
    provider_id: Mapped[str] = mapped_column(ForeignKey('provider_profiles.id'))
    service_id: Mapped[str] = mapped_column(ForeignKey('provider_services.id'))
    detail: Mapped[dict] = mapped_column(JSON)
    score: Mapped[int] = mapped_column(Integer)


class Approval(Record, Base):
    __tablename__ = 'approval_requests'
    recovery_id: Mapped[str] = mapped_column(ForeignKey('recovery_plans.id'), unique=True)
    traveler_id: Mapped[str] = mapped_column(ForeignKey('users.id'))
    status: Mapped[str] = mapped_column(String(20), default='PENDING')
    decided_at: Mapped[str | None] = mapped_column(String(40), nullable=True)


class Event(Record, Base):
    __tablename__ = 'agent_runs'
    organization_id: Mapped[str] = mapped_column(ForeignKey('organizations.id'), index=True)
    journey_id: Mapped[str | None] = mapped_column(ForeignKey('journeys.id'), nullable=True, index=True)
    kind: Mapped[str] = mapped_column(String(60))
    title: Mapped[str] = mapped_column(String(180))
    detail: Mapped[str] = mapped_column(Text)
    actor: Mapped[str] = mapped_column(String(120))


class Communication(Record, Base):
    __tablename__ = 'communication_events'
    organization_id: Mapped[str] = mapped_column(ForeignKey('organizations.id'), index=True)
    journey_id: Mapped[str | None] = mapped_column(ForeignKey('journeys.id'), nullable=True)
    booking_id: Mapped[str | None] = mapped_column(ForeignKey('booking_requests.id'), nullable=True)
    provider_id: Mapped[str | None] = mapped_column(ForeignKey('provider_profiles.id'), nullable=True)
    direction: Mapped[str] = mapped_column(String(16))
    channel: Mapped[str] = mapped_column(String(20), default='sms')
    mode: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(40))
    text: Mapped[str] = mapped_column(Text)
    recipient: Mapped[str] = mapped_column(String(24))
    external_id: Mapped[str | None] = mapped_column(String(180), nullable=True, index=True)
    error: Mapped[str | None] = mapped_column(String(200), nullable=True)


class Callback(Record, Base):
    __tablename__ = 'webhook_receipts'
    external_id: Mapped[str] = mapped_column(String(200), unique=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    result: Mapped[dict] = mapped_column(JSON)


class Payment(Record, Base):
    __tablename__ = 'payments'
    journey_id: Mapped[str] = mapped_column(ForeignKey('journeys.id'), index=True)
    booking_id: Mapped[str] = mapped_column(ForeignKey('booking_requests.id'))
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    status: Mapped[str] = mapped_column(String(30))
    mode: Mapped[str] = mapped_column(String(20), default='demo')
    reference: Mapped[str] = mapped_column(String(80), unique=True)
    idempotency_key: Mapped[str] = mapped_column(String(120), unique=True)


class Refund(Record, Base):
    __tablename__ = 'refunds'
    payment_id: Mapped[str] = mapped_column(ForeignKey('payments.id'))
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(30), default='PENDING')


class Contact(Record, Base):
    __tablename__ = 'trusted_contacts'
    traveler_id: Mapped[str] = mapped_column(ForeignKey('users.id'), index=True)
    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(24))
    consent: Mapped[bool] = mapped_column(Boolean, default=False)


class Incident(Record, Base):
    __tablename__ = 'safety_incidents'
    traveler_id: Mapped[str] = mapped_column(ForeignKey('users.id'), index=True)
    journey_id: Mapped[str | None] = mapped_column(ForeignKey('journeys.id'), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default='OPEN')
    message: Mapped[str] = mapped_column(Text)
    location: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class Impact(Record, Base):
    __tablename__ = 'impact_records'
    payment_id: Mapped[str] = mapped_column(ForeignKey('payments.id'), unique=True)
    provider_id: Mapped[str] = mapped_column(ForeignKey('provider_profiles.id'))
    journey_id: Mapped[str] = mapped_column(ForeignKey('journeys.id'), index=True)
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)


class Audit(Record, Base):
    __tablename__ = 'audit_logs'
    organization_id: Mapped[str] = mapped_column(ForeignKey('organizations.id'), index=True)
    actor: Mapped[str] = mapped_column(String(120))
    action: Mapped[str] = mapped_column(String(100))
    entity_id: Mapped[str] = mapped_column(String(120))


class ToolExecution(Record, Base):
    __tablename__ = 'tool_executions'
    organization_id: Mapped[str] = mapped_column(ForeignKey('organizations.id'), index=True)
    actor: Mapped[str] = mapped_column(String(120))
    name: Mapped[str] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(30))
    summary: Mapped[str] = mapped_column(String(200))


class Conversation(Record, Base):
    __tablename__ = 'conversations'
    journey_id: Mapped[str] = mapped_column(ForeignKey('journeys.id'), index=True)
    provider_id: Mapped[str] = mapped_column(ForeignKey('provider_profiles.id'))


class Message(Record, Base):
    __tablename__ = 'messages'
    conversation_id: Mapped[str] = mapped_column(ForeignKey('conversations.id'), index=True)
    sender_id: Mapped[str] = mapped_column(ForeignKey('users.id'))
    original: Mapped[str] = mapped_column(Text)
    translated: Mapped[str | None] = mapped_column(Text, nullable=True)
    language: Mapped[str] = mapped_column(String(8))
    status: Mapped[str] = mapped_column(String(30), default='RECORDED')


class Notification(Record, Base):
    __tablename__ = 'notifications'
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'), index=True)
    journey_id: Mapped[str | None] = mapped_column(ForeignKey('journeys.id'), nullable=True)
    text: Mapped[str] = mapped_column(Text)
    read: Mapped[bool] = mapped_column(Boolean, default=False)

# Defense in depth for direct database writes. API transitions remain more restrictive.
from sqlalchemy import CheckConstraint
Booking.__table__.append_constraint(CheckConstraint("status IN ('DRAFT','REQUESTED','PENDING_PROVIDER','CONFIRMED','DECLINED','EXPIRED','CANCELLATION_REQUESTED','CANCELED','COMPLETED','FAILED')",name='booking_status_valid'))
Booking.__table__.append_constraint(CheckConstraint('cost_minor >= 0 AND group_size > 0',name='booking_money_capacity_valid'))
Journey.__table__.append_constraint(CheckConstraint("currency IN ('USD','TZS') AND budget_minor > 0 AND group_size > 0",name='journey_budget_valid'))
Payment.__table__.append_constraint(CheckConstraint('amount_minor >= 0',name='payment_nonnegative'))
