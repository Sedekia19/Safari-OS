"""Experience reservations and an explicitly simulated deposit/refund ledger."""
from datetime import date, datetime, timedelta
import hashlib
import json

from fastapi import Depends, HTTPException
from pydantic import Field
from sqlalchemy import select

from .config import settings
from .contracts import Contract, Authorization, Preferences
from .models import Activity, Booking, Callback, Journey, Payment, Provider, Refund, Service
from .domain import (TZ, at_minute, audit, availability_ok, book_journey, emit,
                     record, require_role, rows, traveler_only)
from .views import base_dict, journey_dict


class DirectReservation(Contract):
    service_id: str
    date: date
    start_minute: int = Field(default=720, ge=360, le=1200, strict=True)
    group_size: int = Field(default=1, ge=1, le=50, strict=True)
    currency: str = Field(default='TZS', pattern=r'^(TZS|USD)$')
    language: str = Field(default='en', pattern=r'^(en|sw)$')
    accessible: bool = False
    dietary: list[str] = Field(default_factory=list, max_length=5)
    authorized: bool
    idempotency_key: str = Field(min_length=8, max_length=80)


def reserve_experience(db, user, body):
    require_role(user, 'traveler')
    if not body.authorized:
        raise HTTPException(422, 'Authorize the booking request before submitting')
    key='reservation:'+user.id+':'+body.idempotency_key
    fingerprint=hashlib.sha256(json.dumps(body.model_dump(mode='json'), sort_keys=True).encode()).hexdigest()
    previous=db.scalar(select(Callback).where(Callback.external_id==key))
    if previous:
        if previous.fingerprint!=fingerprint:
            raise HTTPException(409, 'Reservation key reused with different details')
        return db.get(Journey, previous.result['journey_id'])
    service=db.get(Service, body.service_id)
    provider=db.scalar(select(Provider).where(Provider.id==service.provider_id).with_for_update()) if service else None
    if not provider or provider.organization_id!=user.organization_id:
        raise HTTPException(404, 'Service not found')
    if provider.category in {'hotel', 'homestay'}:
        raise HTTPException(422, 'Overnight stays require room inventory; choose a timed experience')
    if body.date<datetime.now(TZ).date():
        raise HTTPException(422, 'Travel date cannot be in the past')
    start=at_minute(body.date.isoformat(), body.start_minute)
    end=start+timedelta(minutes=service.duration_minutes)
    if start<=datetime.now(TZ):
        raise HTTPException(422, 'Choose a future start time')
    if body.language not in provider.languages or (body.accessible and not provider.accessible):
        raise HTTPException(422, 'Provider does not meet your language or accessibility needs')
    if provider.category=='food' and not set(body.dietary).issubset(provider.dietary):
        raise HTTPException(422, 'Provider does not meet your dietary needs')
    if body.currency not in service.prices:
        raise HTTPException(422, 'No quote is available in this currency')
    if not availability_ok(db, provider, start, end, body.group_size):
        raise HTTPException(409, 'This time or group size is unavailable. Choose another slot')
    cost=service.prices[body.currency]*body.group_size
    prefs=Preferences(destination=provider.destination, budget_minor=cost, currency=body.currency,
                      date=body.date.isoformat(), start_minute=body.start_minute,
                      group_size=body.group_size, duration_minutes=max(60,service.duration_minutes),
                      language=body.language, accessible=body.accessible, dietary=body.dietary,
                      interests=[provider.category], extraction_mode='direct-booking')
    journey=record(db, Journey(organization_id=user.organization_id, traveler_id=user.id,
        title=service.title, destination=provider.destination, date=body.date.isoformat(),
        request='Direct experience reservation: '+service.title, currency=body.currency,
        budget_minor=cost, group_size=body.group_size, status='PLANNED', preferences=prefs.model_dump(),
        start_time=start.isoformat(), end_time=end.isoformat(), is_demo=settings.demo_mode))
    record(db, Activity(journey_id=journey.id, provider_id=provider.id, service_id=service.id,
        title=service.title, position=0, category=provider.category, start_time=start.isoformat(),
        end_time=end.isoformat(), cost_minor=cost, status='DRAFT', transfer_minutes=0,
        explanation='Direct reservation. Date, availability, group capacity, language and accessibility checked.'))
    book_journey(db,user,journey)
    record(db, Callback(external_id=key, fingerprint=fingerprint, result={'journey_id':journey.id}))
    return journey


def queue_due_reminders(db):
    """One authorized provider reminder per confirmed booking, within 24 hours."""
    from .domain import queue_sms, dt
    current=datetime.now(TZ)
    for booking in db.scalars(select(Booking).where(Booking.status=='CONFIRMED', Booking.sms_authorized==True)):
        if not current<dt(booking.start_time)<=current+timedelta(hours=24):
            continue
        key='provider-reminder:'+booking.id
        if db.scalar(select(Callback).where(Callback.external_id==key)):
            continue
        journey=db.get(Journey,booking.journey_id)
        queue_sms(db,journey,db.get(Provider,booking.provider_id),
            f'SAFARI OS reminder: {booking.reference}, {booking.start_time[:16]} EAT, {booking.group_size} guest(s). Reply CANCEL {booking.reference} if unavailable.',
            booking,authorized=True)
        record(db, Callback(external_id=key,fingerprint=booking.id,result={'booking_id':booking.id}))


def register_hospitality(app, database, identity, result, ops):
    @app.post('/api/reservations', status_code=201)
    def reserve(body:DirectReservation,user=Depends(identity),db=Depends(database)):
        journey=reserve_experience(db,user,body)
        return result(db,user,journey=journey_dict(db,journey))

    @app.post('/api/payments/{payment_id}/refund')
    def request_refund(payment_id:str,body:Authorization,user=Depends(identity),db=Depends(database)):
        payment=db.scalar(select(Payment).where(Payment.id==payment_id).with_for_update())
        if not payment:raise HTTPException(404,'Payment not found')
        journey=db.get(Journey,payment.journey_id);traveler_only(user,journey)
        if not settings.demo_mode or payment.mode!='demo':
            raise HTTPException(403,'Only demonstration refunds are supported')
        if db.get(Booking,payment.booking_id).status!='CANCELED':
            raise HTTPException(409,'Refund requests require a canceled booking')
        refund=db.scalar(select(Refund).where(Refund.payment_id==payment.id))
        if not refund:
            refund=record(db,Refund(payment_id=payment.id,amount_minor=payment.amount_minor,status='PENDING'))
            audit(db,user,'demo_refund.request',refund.id)
            emit(db,journey.organization_id,'Refund requested','Demo refund awaits operations confirmation; funds remain in budget exposure.',journey_id=journey.id,kind='payment',actor=user.id)
        return result(db,user,refund=base_dict(refund),money_moved=False)

    @app.post('/api/refunds/{refund_id}/confirm-demo')
    def confirm_refund(refund_id:str,body:Authorization,user=Depends(identity),db=Depends(database)):
        ops(user)
        refund=db.scalar(select(Refund).where(Refund.id==refund_id).with_for_update())
        payment=db.get(Payment,refund.payment_id) if refund else None
        journey=db.get(Journey,payment.journey_id) if payment else None
        if not journey or journey.organization_id!=user.organization_id:
            raise HTTPException(404,'Refund not found')
        if not settings.demo_mode or payment.mode!='demo':
            raise HTTPException(403,'Only demonstration refunds are supported')
        if refund.status!='CONFIRMED':
            refund.status='CONFIRMED'
            audit(db,user,'demo_refund.confirm',refund.id)
            emit(db,journey.organization_id,'Demo refund confirmed','Fictional ledger refund confirmed. Budget and community spending updated; no real money moved.',journey_id=journey.id,kind='payment',actor=user.id)
        return result(db,user,refund=base_dict(refund),money_moved=False)

    @app.get('/api/payments/{payment_id}/receipt')
    def receipt(payment_id:str,user=Depends(identity),db=Depends(database)):
        payment=db.get(Payment,payment_id)
        journey=db.get(Journey,payment.journey_id) if payment else None
        if not journey or journey.organization_id!=user.organization_id:
            raise HTTPException(404,'Receipt not found')
        booking=db.get(Booking,payment.booking_id)
        if user.role=='traveler':traveler_only(user,journey)
        elif user.role=='provider' and user.provider_id!=booking.provider_id:
            raise HTTPException(403,'Receipt is not assigned to this provider')
        elif user.role not in {'provider','ops','superadmin'}:
            raise HTTPException(403,'Receipt is not authorized')
        return {'receipt':base_dict(payment),'booking_reference':booking.reference,
                'provider':db.get(Provider,booking.provider_id).name,
                'refunds':[base_dict(r) for r in rows(db,Refund,payment_id=payment.id)],
                'notice':'DEMONSTRATION RECEIPT. No real money moved.' if payment.mode=='demo' else 'Payment receipt'}
