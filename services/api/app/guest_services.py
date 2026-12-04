"""Guest requests, workforce records and booking-derived loyalty and analytics."""
from datetime import date,datetime,timedelta,timezone
from typing import Literal
import secrets
from fastapi import Depends,HTTPException
from pydantic import Field
from sqlalchemy import select
from .config import settings
from .contracts import Contract,Authorization
from .domain import record,require_role,rows
from .models import User,Notification,Provider
from .travel_models import GuestServiceRequest,StaffShift,LoyaltyAccount,Room,StayReservation,StayPayment
from .stays import reservation_for
from .views import base_dict

class ServiceRequest(Contract):
    reservation_id:str
    kind:Literal['check_in','check_out','room_service','concierge','feedback']
    message:str=Field(min_length=5,max_length=800)
    authorized:Literal[True]

class ServiceResponse(Contract):
    status:Literal['ACKNOWLEDGED','DONE']
    response:str=Field(min_length=5,max_length=800)

class ShiftRequest(Contract):
    provider_id:str|None=None
    staff_name:str=Field(min_length=2,max_length=100)
    job:str=Field(min_length=3,max_length=100)
    starts_at:datetime
    ends_at:datetime
    pay_minor:int=Field(ge=0,strict=True)
    currency:Literal['TZS','USD']='TZS'

class ShiftAction(Contract):
    action:Literal['check_in','complete','pay_demo']

class LoyaltyConsent(Contract):
    marketing_consent:bool

def loyalty_account(db,user):
    account=db.scalar(select(LoyaltyAccount).where(LoyaltyAccount.traveler_id==user.id))
    if not account:account=record(db,LoyaltyAccount(traveler_id=user.id,referral_code='SF-'+secrets.token_hex(5).upper()))
    return account

def loyalty_summary(db,user):
    account=loyalty_account(db,user)
    completed=rows(db,StayReservation,traveler_id=user.id,status='COMPLETED')
    referred=[]
    for friend in rows(db,LoyaltyAccount,referred_by=user.id):
        if db.scalar(select(StayReservation.id).where(StayReservation.traveler_id==friend.traveler_id,StayReservation.status=='COMPLETED').limit(1)):referred.append(friend.traveler_id)
    payments=list(db.scalars(select(StayPayment).join(StayReservation,StayReservation.id==StayPayment.reservation_id).where(StayReservation.traveler_id==user.id,StayPayment.status.in_(['SUCCEEDED_DEMO','REFUND_PENDING']))))
    community={}
    for payment in payments:
        stay=db.get(StayReservation,payment.reservation_id);room=db.get(Room,stay.room_id);provider=db.get(Provider,room.provider_id)
        if provider.community_owned:community[stay.currency]=community.get(stay.currency,0)+payment.amount_minor
    return {'referral_code':account.referral_code,'completed_stays':len(completed),'completed_referrals':len(referred),'points':len(completed)*10+len(referred)*5,
        'marketing_consent':account.marketing_consent,'community_stay_spending':community,'is_demo':settings.demo_mode,
        'explanation':'10 points per completed stay, plus 5 when a referred traveler completes their first stay. Points are not cash or a redeemable discount in this build. Spending includes pending refunds until the refund is confirmed.'}

def services_state(db,user):
    reservations=list(db.scalars(select(StayReservation).where(StayReservation.organization_id==user.organization_id)))
    if user.role=='traveler':reservations=[r for r in reservations if r.traveler_id==user.id]
    if user.role=='provider':reservations=[r for r in reservations if db.get(Room,r.room_id).provider_id==user.provider_id]
    ids=[r.id for r in reservations]
    requests=list(db.scalars(select(GuestServiceRequest).where(GuestServiceRequest.reservation_id.in_(ids)).order_by(GuestServiceRequest.created_at.desc()))) if ids else []
    shifts=[];analytics=None
    if user.role in {'ops','superadmin','provider'}:
        shifts=list(db.scalars(select(StaffShift).where(StaffShift.organization_id==user.organization_id).order_by(StaffShift.starts_at)))
        if user.role=='provider':shifts=[s for s in shifts if s.provider_id==user.provider_id]
        rooms=list(db.scalars(select(Room).where(Room.organization_id==user.organization_id,Room.active==True)))
        if user.role=='provider':rooms=[r for r in rooms if r.provider_id==user.provider_id]
        current=date.today();occupied=set();held=set();revenue={};outstanding={}
        for reservation in reservations:
            if reservation.status in {'REQUESTED','CONFIRMED'}:
                for offset in range(7):
                    day=str(current+timedelta(days=offset))
                    if reservation.check_in<=day<reservation.check_out:
                        (occupied if reservation.status=='CONFIRMED' else held).add((reservation.room_id,day))
            paid=sum(p.amount_minor for p in rows(db,StayPayment,reservation_id=reservation.id) if p.status in {'SUCCEEDED_DEMO','REFUND_PENDING'})
            revenue[reservation.currency]=revenue.get(reservation.currency,0)+paid
            if reservation.status in {'CONFIRMED','COMPLETED'}:outstanding[reservation.currency]=outstanding.get(reservation.currency,0)+max(0,reservation.cost_minor-paid)
        analytics={'period_start':str(current),'period_end':str(current+timedelta(days=7)),'available_room_nights':len(rooms)*7,'confirmed_room_nights':len(occupied),'pending_room_nights':len(held-occupied),'confirmed_occupancy_percent':round(len(occupied)/(len(rooms)*7)*100,1) if rooms else 0,'recorded_receipts':revenue,'unpaid_balances':outstanding,'pricing_mode':'Fixed demonstration nightly quotes. Demand forecasting needs historical data.'}
    return {'requests':[{**base_dict(request),'stay_reference':db.get(StayReservation,request.reservation_id).reference} for request in requests],'shifts':[base_dict(s) for s in shifts],
        'staff_providers':[{'id':p.id,'name':p.name} for p in db.scalars(select(Provider).where(Provider.organization_id==user.organization_id))] if user.role in {'ops','superadmin'} else [],
        'analytics':analytics,'loyalty':loyalty_summary(db,user) if user.role=='traveler' else None}

def register_guest_services(app,database,identity):
    @app.get('/api/hospitality/state')
    def state(user=Depends(identity),db=Depends(database)):
        return services_state(db,user)

    @app.post('/api/hospitality/requests',status_code=201)
    def request_service(body:ServiceRequest,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler');stay,_=reservation_for(db,user,body.reservation_id)
        if stay.traveler_id!=user.id:raise HTTPException(403,'This is not your stay')
        if stay.status not in {'CONFIRMED','COMPLETED'}:raise HTTPException(409,'A confirmed stay is required for this request')
        if stay.status=='COMPLETED' and body.kind!='feedback':raise HTTPException(409,'Only feedback can be added to a completed stay')
        item=record(db,GuestServiceRequest(reservation_id=stay.id,traveler_id=user.id,kind=body.kind,message=body.message))
        return {'request':base_dict(item)}

    @app.post('/api/hospitality/requests/{request_id}/respond')
    def respond(request_id:str,body:ServiceResponse,user=Depends(identity),db=Depends(database)):
        item=db.get(GuestServiceRequest,request_id)
        if not item:raise HTTPException(404,'Request not found')
        reservation_for(db,user,item.reservation_id,manage=True)
        item.status=body.status;item.response=body.response
        db.add(Notification(user_id=item.traveler_id,text='Guest service response: '+body.response))
        return {'request':base_dict(item)}

    @app.post('/api/hospitality/shifts',status_code=201)
    def schedule(body:ShiftRequest,user=Depends(identity),db=Depends(database)):
        require_role(user,'ops','superadmin')
        if not body.starts_at.tzinfo or not body.ends_at.tzinfo or not body.starts_at<body.ends_at or (body.ends_at-body.starts_at)>timedelta(hours=24):raise HTTPException(422,'Choose a timezone-aware shift of less than 24 hours')
        if body.provider_id:
            provider=db.get(Provider,body.provider_id)
            if not provider or provider.organization_id!=user.organization_id:raise HTTPException(404,'Provider not found')
        shift=record(db,StaffShift(organization_id=user.organization_id,**{**body.model_dump(),'starts_at':body.starts_at.isoformat(),'ends_at':body.ends_at.isoformat()}))
        return {'shift':base_dict(shift)}

    @app.post('/api/hospitality/shifts/{shift_id}/action')
    def shift_action(shift_id:str,body:ShiftAction,user=Depends(identity),db=Depends(database)):
        require_role(user,'ops','superadmin','provider')
        shift=db.scalar(select(StaffShift).where(StaffShift.id==shift_id).with_for_update())
        if not shift or shift.organization_id!=user.organization_id or (user.role=='provider' and shift.provider_id!=user.provider_id):raise HTTPException(404,'Shift not found')
        if body.action=='check_in':
            if shift.status!='SCHEDULED':raise HTTPException(409,'Shift is not awaiting attendance')
            if datetime.fromisoformat(shift.starts_at)>datetime.now(timezone.utc)+timedelta(hours=1):raise HTTPException(409,'This shift has not started yet')
            shift.status='CHECKED_IN'
        elif body.action=='complete':
            if shift.status!='CHECKED_IN':raise HTTPException(409,'Record attendance before completing the shift')
            shift.status='COMPLETED'
        else:
            require_role(user,'ops','superadmin')
            if not settings.demo_mode:raise HTTPException(403,'Live payroll is not connected')
            if shift.status!='COMPLETED':raise HTTPException(409,'Complete the shift before recording payroll')
            shift.payroll_status='PAID_DEMO'
        return {'shift':base_dict(shift),'money_moved':False}

    @app.post('/api/hospitality/stays/{reservation_id}/complete')
    def complete(reservation_id:str,body:Authorization,user=Depends(identity),db=Depends(database)):
        stay,_=reservation_for(db,user,reservation_id,manage=True)
        if stay.status!='CONFIRMED':raise HTTPException(409,'Stay is not confirmed')
        if stay.check_out>str(date.today()):raise HTTPException(409,'A future stay cannot be marked completed')
        stay.status='COMPLETED'
        return {'completed':True}

    @app.post('/api/hospitality/loyalty/consent')
    def consent(body:LoyaltyConsent,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler');account=loyalty_account(db,user);account.marketing_consent=body.marketing_consent
        return {'loyalty':loyalty_summary(db,user),'messages_sent':False}
