"""Date-based room inventory and sharing that requires two travelers' consent."""
from datetime import date,timedelta
import hashlib,json,secrets,math
from typing import Literal
from fastapi import Depends,HTTPException
from pydantic import Field
from sqlalchemy import select
from .config import settings
from .contracts import Contract,Authorization
from .domain import record,require_role,rows
from .models import Provider,User,Notification
from .travel_models import Room,StayReservation,ShareRequest,StayPayment,DestinationContent
from .views import base_dict

ACTIVE={'REQUESTED','CONFIRMED'}

def dates(start,end):
    if start<date.today() or not start<end or (end-start).days>30:
        raise HTTPException(422,'Choose a future stay of 1 to 30 nights')
    return (end-start).days

def overlaps(db,room_id,start,end,exclude=None):
    return [r for r in db.scalars(select(StayReservation).where(StayReservation.room_id==room_id,StayReservation.status.in_(ACTIVE),StayReservation.check_in<str(end),StayReservation.check_out>str(start))) if r.id!=exclude]

def remaining_beds(db,room,start,end,exclude=None):
    reservations=overlaps(db,room.id,start,end,exclude)
    if any(r.kind=='private' for r in reservations):return 0
    occupied=0;cursor=start
    while cursor<end:
        occupied=max(occupied,sum(r.guests for r in reservations if r.check_in<=str(cursor)<r.check_out))
        cursor+=timedelta(days=1)
    return room.capacity-occupied

def room_for(db,user,room_id,lock=False):
    query=select(Room).where(Room.id==room_id,Room.organization_id==user.organization_id)
    room=db.scalar(query.with_for_update() if lock else query)
    if not room or not room.active:raise HTTPException(404,'Room not found')
    return room

def reservation_for(db,user,reservation_id,manage=False):
    reservation=db.get(StayReservation,reservation_id)
    if not reservation or reservation.organization_id!=user.organization_id:raise HTTPException(404,'Stay not found')
    room=room_for(db,user,reservation.room_id)
    if user.role in {'ops','superadmin'} or (user.role=='provider' and room.provider_id==user.provider_id):return reservation,room
    if not manage and user.role=='traveler' and reservation.traveler_id==user.id:return reservation,room
    raise HTTPException(403,'This stay is not authorized for your account')

def stay_dict(db,reservation):
    room=db.get(Room,reservation.room_id)
    payments=rows(db,StayPayment,reservation_id=reservation.id)
    paid=sum(p.amount_minor for p in payments if p.status in {'SUCCEEDED_DEMO','REFUND_PENDING'})
    return {**base_dict(reservation),'room_title':room.title,'destination':room.destination,'provider_name':db.get(Provider,room.provider_id).name,
        'nights':(date.fromisoformat(reservation.check_out)-date.fromisoformat(reservation.check_in)).days,
        'paid_minor':paid,'outstanding_minor':max(0,reservation.cost_minor-paid) if reservation.status in ACTIVE else 0,
        'payments':[base_dict(p) for p in payments],'is_demo':room.is_demo}

class StayRequest(Contract):
    room_id:str
    check_in:date
    check_out:date
    guests:int=Field(default=1,ge=1,le=12,strict=True)
    kind:Literal['private','shared']='private'
    currency:Literal['USD','TZS']='TZS'
    share_consent:bool=False
    authorized:Literal[True]
    idempotency_key:str=Field(min_length=8,max_length=80)

class JoinRequest(Contract):
    guests:int=Field(default=1,ge=1,le=6,strict=True)
    message:str=Field(min_length=5,max_length=500)
    consent:Literal[True]

class Decision(Contract):
    action:Literal['accept','decline','cancel']

class ShareDecision(Contract):
    approved:bool

class StayPay(Contract):
    amount_minor:int=Field(gt=0,strict=True)
    authorized:Literal[True]
    idempotency_key:str=Field(min_length=8,max_length=80)

def reserve_stay(db,user,body):
    require_role(user,'traveler')
    nights=dates(body.check_in,body.check_out)
    key=user.id+':stay:'+body.idempotency_key
    fingerprint=hashlib.sha256(json.dumps(body.model_dump(mode='json'),sort_keys=True).encode()).hexdigest()
    previous=db.scalar(select(StayReservation).where(StayReservation.idempotency_key==key))
    if previous:
        if previous.fingerprint!=fingerprint:raise HTTPException(409,'Reservation key reused with different details')
        return previous
    room=room_for(db,user,body.room_id,lock=True)
    if body.guests>room.capacity:raise HTTPException(422,'Room does not fit your group')
    if overlaps(db,room.id,body.check_in,body.check_out):raise HTTPException(409,'This room is reserved for some of these nights. Choose another room or request to join an open shared stay')
    if body.kind=='shared' and (not room.share_allowed or not body.share_consent):raise HTTPException(422,'Sharing requires an eligible room and your explicit consent')
    nightly=room.prices[body.currency]
    cost=nights*(math.ceil(nightly/room.capacity)*body.guests if body.kind=='shared' else nightly)
    reservation=record(db,StayReservation(organization_id=user.organization_id,traveler_id=user.id,room_id=room.id,reference='ST-'+secrets.token_hex(4).upper(),
        check_in=str(body.check_in),check_out=str(body.check_out),guests=body.guests,kind=body.kind,status='REQUESTED',currency=body.currency,cost_minor=cost,
        share_open=body.kind=='shared' and body.share_consent,idempotency_key=key,fingerprint=fingerprint))
    reservation.group_id=reservation.id if body.kind=='shared' else None
    db.add(Notification(user_id=user.id,text=f'{reservation.reference}: stay requested. Awaiting accommodation confirmation.'))
    return reservation

def travel_state(db,user):
    rooms=list(db.scalars(select(Room).where(Room.organization_id==user.organization_id).order_by(Room.id)))
    own=list(db.scalars(select(StayReservation).where(StayReservation.organization_id==user.organization_id).order_by(StayReservation.created_at.desc())))
    if user.role=='traveler':own=[r for r in own if r.traveler_id==user.id]
    if user.role=='provider':own=[r for r in own if any(room.id==r.room_id and room.provider_id==user.provider_id for room in rooms)]
    offers=[]
    if user.role=='traveler':
        for host in db.scalars(select(StayReservation).where(StayReservation.organization_id==user.organization_id,StayReservation.kind=='shared',StayReservation.status=='CONFIRMED',StayReservation.share_open==True,StayReservation.check_out>str(date.today()))):
            room=db.get(Room,host.room_id)
            remaining=remaining_beds(db,room,date.fromisoformat(host.check_in),date.fromisoformat(host.check_out))
            if remaining>0:
                offers.append({'id':host.id,'room_id':room.id,'room_title':room.title,'destination':room.destination,'check_in':host.check_in,'check_out':host.check_out,
                    'beds_available':remaining,'capacity':room.capacity,'prices_per_bed':{currency:math.ceil(amount/room.capacity) for currency,amount in room.prices.items()},
                    'host_alias':'Traveler '+host.traveler_id[-5:].upper(),'currency':host.currency,'total_per_place_minor':(date.fromisoformat(host.check_out)-date.fromisoformat(host.check_in)).days*math.ceil(room.prices[host.currency]/room.capacity),'is_owner':host.traveler_id==user.id,'is_demo':room.is_demo})
    requests=[]
    for request in db.scalars(select(ShareRequest).join(StayReservation,ShareRequest.host_reservation_id==StayReservation.id).where(StayReservation.organization_id==user.organization_id).order_by(ShareRequest.created_at.desc())):
        host=db.get(StayReservation,request.host_reservation_id)
        if user.role=='traveler' and user.id in {host.traveler_id,request.requester_id}:
            requests.append({**base_dict(request),'is_host':host.traveler_id==user.id,'room_title':db.get(Room,host.room_id).title,'requester_alias':'Traveler '+request.requester_id[-5:].upper()})
    content=list(db.scalars(select(DestinationContent).where(DestinationContent.organization_id==user.organization_id).order_by(DestinationContent.destination,DestinationContent.kind))) if user.role!='provider' else []
    return {'rooms':[{**base_dict(room),'provider_name':db.get(Provider,room.provider_id).name} for room in rooms],
        'reservations':[stay_dict(db,r) for r in own],'share_offers':offers,'share_requests':requests,'content':[base_dict(c) for c in content],
        'booking_integration':{'mode':'internal','status':'Connected to SAFARI OS room inventory','external_inventory_connected':False},
        'payment_integration':{'mode':'demo','money_moves':False},'is_demo':settings.demo_mode}

def register_stays(app,database,identity):
    @app.get('/api/travel/state')
    def state(user=Depends(identity),db=Depends(database)):
        return travel_state(db,user)

    @app.get('/api/stays/availability')
    def availability(check_in:date,check_out:date,user=Depends(identity),db=Depends(database)):
        dates(check_in,check_out)
        rooms=db.scalars(select(Room).where(Room.organization_id==user.organization_id,Room.active==True))
        return {'rooms':[{'room_id':r.id,'private_available':not overlaps(db,r.id,check_in,check_out),'beds_available':remaining_beds(db,r,check_in,check_out)} for r in rooms]}

    @app.post('/api/stays',status_code=201)
    def book(body:StayRequest,user=Depends(identity),db=Depends(database)):
        reservation=reserve_stay(db,user,body)
        return {'reservation':stay_dict(db,reservation),'travel':travel_state(db,user)}

    @app.post('/api/stays/{reservation_id}/respond')
    def respond(reservation_id:str,body:Decision,user=Depends(identity),db=Depends(database)):
        reservation,room=reservation_for(db,user,reservation_id)
        db.scalar(select(Room).where(Room.id==room.id).with_for_update())
        if body.action in {'accept','decline'}:
            reservation_for(db,user,reservation_id,manage=True)
            target='CONFIRMED' if body.action=='accept' else 'DECLINED'
            if reservation.status==target:return {'travel':travel_state(db,user)}
            if reservation.status!='REQUESTED':raise HTTPException(409,'Only a requested stay can be accepted or declined')
        else:
            target='CANCELED'
            if reservation.status not in ACTIVE and reservation.status!='CANCELED':raise HTTPException(409,'Stay cannot be canceled in this state')
        reservation.status=target
        if target in {'CANCELED','DECLINED'}:
            reservation.share_open=False
            for request in rows(db,ShareRequest,host_reservation_id=reservation.id,status='PENDING'):request.status='DECLINED'
            for payment in rows(db,StayPayment,reservation_id=reservation.id):
                if payment.status=='SUCCEEDED_DEMO':payment.status='REFUND_PENDING'
        db.add(Notification(user_id=reservation.traveler_id,text=f'{reservation.reference}: {target.lower()}'))
        db.flush();return {'travel':travel_state(db,user)}

    @app.post('/api/stays/{reservation_id}/join')
    def join(reservation_id:str,body:JoinRequest,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler')
        host=db.get(StayReservation,reservation_id)
        if not host or host.organization_id!=user.organization_id:raise HTTPException(404,'Shared stay not found')
        room=room_for(db,user,host.room_id,lock=True)
        if host.traveler_id==user.id:raise HTTPException(422,'You already host this shared stay')
        if not host.share_open or host.kind!='shared' or host.status!='CONFIRMED':raise HTTPException(409,'This sharing offer is closed')
        if date.fromisoformat(host.check_in)<date.today():raise HTTPException(409,'This stay has already started')
        if body.guests>remaining_beds(db,room,date.fromisoformat(host.check_in),date.fromisoformat(host.check_out)):raise HTTPException(409,'Not enough shared places remain')
        old=db.scalar(select(ShareRequest).where(ShareRequest.host_reservation_id==host.id,ShareRequest.requester_id==user.id,ShareRequest.status.in_(['PENDING','ACCEPTED'])))
        if old:return {'travel':travel_state(db,user)}
        request=record(db,ShareRequest(host_reservation_id=host.id,requester_id=user.id,guests=body.guests,message=body.message,status='PENDING'))
        db.add(Notification(user_id=host.traveler_id,text='A traveler requested to join your shared stay. Review the request before accepting.'))
        return {'share_request':base_dict(request),'travel':travel_state(db,user)}

    @app.post('/api/stay-sharing/{request_id}/respond')
    def share_response(request_id:str,body:ShareDecision,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler')
        request=db.get(ShareRequest,request_id)
        host=db.get(StayReservation,request.host_reservation_id) if request else None
        if not host or host.traveler_id!=user.id:raise HTTPException(404,'Sharing request not found')
        room=room_for(db,user,host.room_id,lock=True)
        if request.status!='PENDING':return {'travel':travel_state(db,user)}
        if not body.approved:request.status='DECLINED'
        else:
            start=date.fromisoformat(host.check_in);end=date.fromisoformat(host.check_out)
            if not host.share_open or host.status!='CONFIRMED' or start<date.today():raise HTTPException(409,'Sharing offer is no longer available')
            if request.guests>remaining_beds(db,room,start,end):raise HTTPException(409,'No shared places remain')
            cost=(end-start).days*math.ceil(room.prices[host.currency]/room.capacity)*request.guests
            reservation=record(db,StayReservation(organization_id=host.organization_id,traveler_id=request.requester_id,room_id=room.id,reference='ST-'+secrets.token_hex(4).upper(),check_in=host.check_in,check_out=host.check_out,guests=request.guests,kind='shared',status='REQUESTED',currency=host.currency,cost_minor=cost,share_open=False,group_id=host.id,idempotency_key='share:'+request.id,fingerprint=request.id))
            request.reservation_id=reservation.id;request.status='ACCEPTED'
        db.add(Notification(user_id=request.requester_id,text='Shared-stay request '+request.status.lower()+'. Accommodation confirmation is still required for a new reservation.'))
        db.flush();return {'travel':travel_state(db,user)}

    @app.post('/api/stays/{reservation_id}/close-sharing')
    def close_share(reservation_id:str,body:Authorization,user=Depends(identity),db=Depends(database)):
        reservation,_=reservation_for(db,user,reservation_id)
        if reservation.traveler_id!=user.id:raise HTTPException(403,'Only the host traveler can close sharing')
        reservation.share_open=False
        for request in rows(db,ShareRequest,host_reservation_id=reservation.id,status='PENDING'):request.status='DECLINED'
        db.flush();return {'travel':travel_state(db,user)}

    @app.post('/api/stays/{reservation_id}/payments/demo')
    def pay(reservation_id:str,body:StayPay,user=Depends(identity),db=Depends(database)):
        reservation,room=reservation_for(db,user,reservation_id)
        if user.id!=reservation.traveler_id:raise HTTPException(403,'Only the traveler can authorize a payment')
        if not settings.demo_mode:raise HTTPException(403,'No live stay payment adapter is configured')
        db.scalar(select(Room).where(Room.id==room.id).with_for_update())
        key=user.id+':stay-pay:'+body.idempotency_key
        old=db.scalar(select(StayPayment).where(StayPayment.idempotency_key==key))
        if old:
            if old.reservation_id!=reservation.id or old.amount_minor!=body.amount_minor:raise HTTPException(409,'Payment key reused with different details')
            return {'travel':travel_state(db,user)}
        if reservation.status!='CONFIRMED':raise HTTPException(409,'Accommodation must confirm before payment')
        paid=sum(p.amount_minor for p in rows(db,StayPayment,reservation_id=reservation.id) if p.status=='SUCCEEDED_DEMO')
        if body.amount_minor>reservation.cost_minor-paid:raise HTTPException(409,'Payment exceeds the unpaid balance')
        record(db,StayPayment(reservation_id=reservation.id,amount_minor=body.amount_minor,reference='DEMO-ST-'+secrets.token_hex(4).upper(),idempotency_key=key))
        return {'travel':travel_state(db,user),'money_moved':False}

    @app.post('/api/stays/{reservation_id}/refund-demo')
    def refund(reservation_id:str,body:Authorization,user=Depends(identity),db=Depends(database)):
        require_role(user,'ops','superadmin');reservation,_=reservation_for(db,user,reservation_id,manage=True)
        if not settings.demo_mode:raise HTTPException(403,'Only demo refunds are supported')
        if reservation.status!='CANCELED':raise HTTPException(409,'Stay is not canceled')
        for payment in rows(db,StayPayment,reservation_id=reservation.id):
            if payment.status=='REFUND_PENDING':payment.status='REFUNDED_DEMO'
        db.flush();return {'travel':travel_state(db,user),'money_moved':False}
