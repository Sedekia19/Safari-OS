"""Room inventory, consensual sharing, destination content and scoped safety data."""
from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, Text, JSON, BigInteger, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base
from .models import Record


class Room(Record,Base):
    __tablename__='stay_rooms'
    organization_id: Mapped[str]=mapped_column(ForeignKey('organizations.id'),index=True)
    provider_id: Mapped[str]=mapped_column(ForeignKey('provider_profiles.id'))
    title: Mapped[str]=mapped_column(String(160))
    destination: Mapped[str]=mapped_column(String(80),index=True)
    description: Mapped[str]=mapped_column(Text)
    room_type: Mapped[str]=mapped_column(String(40))
    capacity: Mapped[int]=mapped_column(Integer)
    prices: Mapped[dict]=mapped_column(JSON)
    amenities: Mapped[list]=mapped_column(JSON,default=list)
    share_allowed: Mapped[bool]=mapped_column(Boolean,default=False)
    accessible: Mapped[bool]=mapped_column(Boolean,default=False)
    active: Mapped[bool]=mapped_column(Boolean,default=True)
    is_demo: Mapped[bool]=mapped_column(Boolean,default=True)
    __table_args__=(CheckConstraint('capacity > 0',name='stay_capacity_positive'),)


class StayReservation(Record,Base):
    __tablename__='stay_reservations'
    organization_id: Mapped[str]=mapped_column(ForeignKey('organizations.id'),index=True)
    traveler_id: Mapped[str]=mapped_column(ForeignKey('users.id'),index=True)
    room_id: Mapped[str]=mapped_column(ForeignKey('stay_rooms.id'),index=True)
    reference: Mapped[str]=mapped_column(String(30),unique=True)
    check_in: Mapped[str]=mapped_column(String(10),index=True)
    check_out: Mapped[str]=mapped_column(String(10),index=True)
    guests: Mapped[int]=mapped_column(Integer)
    kind: Mapped[str]=mapped_column(String(16))
    status: Mapped[str]=mapped_column(String(30),default='REQUESTED')
    currency: Mapped[str]=mapped_column(String(3))
    cost_minor: Mapped[int]=mapped_column(BigInteger)
    share_open: Mapped[bool]=mapped_column(Boolean,default=False)
    group_id: Mapped[str|None]=mapped_column(String(36),nullable=True)
    idempotency_key: Mapped[str]=mapped_column(String(160),unique=True)
    fingerprint: Mapped[str]=mapped_column(String(64))
    __table_args__=(CheckConstraint('guests > 0 AND cost_minor >= 0',name='stay_money_guests_valid'),)


class ShareRequest(Record,Base):
    __tablename__='stay_share_requests'
    host_reservation_id: Mapped[str]=mapped_column(ForeignKey('stay_reservations.id'),index=True)
    requester_id: Mapped[str]=mapped_column(ForeignKey('users.id'),index=True)
    guests: Mapped[int]=mapped_column(Integer)
    message: Mapped[str]=mapped_column(String(500))
    status: Mapped[str]=mapped_column(String(30),default='PENDING')
    reservation_id: Mapped[str|None]=mapped_column(ForeignKey('stay_reservations.id'),nullable=True)


class StayPayment(Record,Base):
    __tablename__='stay_payments'
    reservation_id: Mapped[str]=mapped_column(ForeignKey('stay_reservations.id'),index=True)
    amount_minor: Mapped[int]=mapped_column(BigInteger)
    reference: Mapped[str]=mapped_column(String(40),unique=True)
    idempotency_key: Mapped[str]=mapped_column(String(160),unique=True)
    status: Mapped[str]=mapped_column(String(30),default='SUCCEEDED_DEMO')
    __table_args__=(CheckConstraint('amount_minor > 0',name='stay_payment_positive'),)


class DestinationContent(Record,Base):
    __tablename__='destination_content'
    organization_id: Mapped[str]=mapped_column(ForeignKey('organizations.id'),index=True)
    destination: Mapped[str]=mapped_column(String(80),index=True)
    kind: Mapped[str]=mapped_column(String(20))
    title: Mapped[str]=mapped_column(String(160))
    summary: Mapped[str]=mapped_column(String(500))
    detail: Mapped[str]=mapped_column(Text)
    source_url: Mapped[str]=mapped_column(String(500))
    starts_at: Mapped[str|None]=mapped_column(String(40),nullable=True)
    ends_at: Mapped[str|None]=mapped_column(String(40),nullable=True)
    provider_id: Mapped[str|None]=mapped_column(ForeignKey('provider_profiles.id'),nullable=True)
    is_demo: Mapped[bool]=mapped_column(Boolean,default=False)


class LiveLocation(Record,Base):
    __tablename__='traveler_location_shares'
    traveler_id: Mapped[str]=mapped_column(ForeignKey('users.id'),unique=True)
    enabled: Mapped[bool]=mapped_column(Boolean,default=False)
    consent_key: Mapped[str|None]=mapped_column(String(64),nullable=True)
    trip_tracking: Mapped[bool]=mapped_column(Boolean,default=False,server_default='false')
    lat: Mapped[float|None]=mapped_column(Float,nullable=True)
    lng: Mapped[float|None]=mapped_column(Float,nullable=True)
    accuracy_m: Mapped[float|None]=mapped_column(Float,nullable=True)
    captured_at: Mapped[str|None]=mapped_column(String(40),nullable=True)
    expires_at: Mapped[str|None]=mapped_column(String(40),nullable=True)


class AssistanceUpdate(Record,Base):
    __tablename__='assistance_updates'
    incident_id: Mapped[str]=mapped_column(ForeignKey('safety_incidents.id'),index=True)
    operator_id: Mapped[str]=mapped_column(ForeignKey('users.id'))
    status: Mapped[str]=mapped_column(String(30))
    message: Mapped[str]=mapped_column(String(600))


class Advisory(Record,Base):
    __tablename__='travel_advisories'
    organization_id: Mapped[str]=mapped_column(ForeignKey('organizations.id'),index=True)
    destination: Mapped[str]=mapped_column(String(80),index=True)
    category: Mapped[str]=mapped_column(String(20))
    severity: Mapped[str]=mapped_column(String(20))
    title: Mapped[str]=mapped_column(String(160))
    detail: Mapped[str]=mapped_column(String(1500))
    source_url: Mapped[str]=mapped_column(String(500))
    expires_at: Mapped[str]=mapped_column(String(40))
    is_demo: Mapped[bool]=mapped_column(Boolean,default=False)


class AdvisorySubscription(Record,Base):
    __tablename__='advisory_subscriptions'
    traveler_id: Mapped[str]=mapped_column(ForeignKey('users.id'),unique=True)
    destinations: Mapped[list]=mapped_column(JSON,default=list)
    enabled: Mapped[bool]=mapped_column(Boolean,default=True)


class GuestServiceRequest(Record,Base):
    __tablename__='guest_service_requests'
    reservation_id: Mapped[str]=mapped_column(ForeignKey('stay_reservations.id'),index=True)
    traveler_id: Mapped[str]=mapped_column(ForeignKey('users.id'))
    kind: Mapped[str]=mapped_column(String(30))
    message: Mapped[str]=mapped_column(String(800))
    status: Mapped[str]=mapped_column(String(30),default='OPEN')
    response: Mapped[str|None]=mapped_column(String(800),nullable=True)


class StaffShift(Record,Base):
    __tablename__='hospitality_staff_shifts'
    organization_id: Mapped[str]=mapped_column(ForeignKey('organizations.id'),index=True)
    provider_id: Mapped[str|None]=mapped_column(ForeignKey('provider_profiles.id'),nullable=True)
    staff_name: Mapped[str]=mapped_column(String(100))
    job: Mapped[str]=mapped_column(String(100))
    starts_at: Mapped[str]=mapped_column(String(40))
    ends_at: Mapped[str]=mapped_column(String(40))
    pay_minor: Mapped[int]=mapped_column(BigInteger)
    currency: Mapped[str]=mapped_column(String(3))
    status: Mapped[str]=mapped_column(String(30),default='SCHEDULED')
    payroll_status: Mapped[str]=mapped_column(String(30),default='UNPAID')


class LoyaltyAccount(Record,Base):
    __tablename__='traveler_loyalty'
    traveler_id: Mapped[str]=mapped_column(ForeignKey('users.id'),unique=True)
    referral_code: Mapped[str]=mapped_column(String(30),unique=True)
    referred_by: Mapped[str|None]=mapped_column(ForeignKey('users.id'),nullable=True)
    marketing_consent: Mapped[bool]=mapped_column(Boolean,default=False)
