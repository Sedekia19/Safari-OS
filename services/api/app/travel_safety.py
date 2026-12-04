"""Consented latest locations, incident snapshots, sourced alerts and forecast integration."""
from datetime import datetime,timedelta,timezone
from typing import Literal
import math,time,secrets
import httpx
from fastapi import Depends,HTTPException
from pydantic import Field,field_validator
from sqlalchemy import select
from .config import settings
from .contracts import Contract,Authorization
from .db import now
from .domain import record,rows,require_role
from .models import User,Incident,Contact,Communication,Notification
from .travel_models import LiveLocation,AssistanceUpdate,Advisory,AdvisorySubscription
from .views import base_dict

DESTINATIONS={'Zanzibar':(-6.1622,39.1921),'Dar es Salaam':(-6.7924,39.2083),'Arusha':(-3.3869,36.6830),'Moshi':(-3.3430,37.3507)}
_weather_cache={}
EMERGENCY_CONTACTS=[
    {'name':'Police / emergency assistance','number':'112','source_url':'https://www.gov.uk/foreign-travel-advice/tanzania/getting-help','reviewed_at':'2026-12-04'},
    {'name':'Fire services','number':'114','source_url':'https://travel.state.gov/en/international-travel/travel-advisories/tanzania.html','reviewed_at':'2026-12-04'},
]
OFFICIAL_SOURCES=[
    {'name':'Tanzania Meteorological Authority warnings','category':'weather','url':'https://meteo.go.tz/alerts'},
    {'name':'TANAPA park announcements','category':'park','url':'https://tanzaniaparks.go.tz/news'},
    {'name':'Tanzania travel advice','category':'travel','url':'https://www.gov.uk/foreign-travel-advice/tanzania'},
]

def active_location(location):
    return bool(location and location.enabled and location.expires_at and datetime.fromisoformat(location.expires_at)>datetime.now(timezone.utc))

def location_dict(location):
    if not active_location(location):return {'enabled':False,'status':'not_sharing'}
    return {**{key:value for key,value in base_dict(location).items() if key!='consent_key'},'status':'sharing','seconds_since_fix':max(0,int((datetime.now(timezone.utc)-datetime.fromisoformat(location.captured_at)).total_seconds()))}

def stop_location(db,user_id):
    location=db.scalar(select(LiveLocation).where(LiveLocation.traveler_id==user_id).with_for_update())
    if location:
        location.enabled=False;location.trip_tracking=False;location.consent_key=None;location.lat=None;location.lng=None;location.accuracy_m=None;location.captured_at=None;location.expires_at=None

class LocationStart(Authorization):
    share_with_operations:bool=False

class LocationUpdate(Contract):
    sharing_id:str=Field(min_length=20,max_length=64)
    lat:float=Field(ge=-90,le=90,allow_inf_nan=False)
    lng:float=Field(ge=-180,le=180,allow_inf_nan=False)
    accuracy_m:float=Field(ge=0,le=100000,allow_inf_nan=False)
    captured_at:datetime
    consent:Literal[True]

class SOSRequest(Contract):
    message:str=Field(min_length=5,max_length=500)
    include_location:bool=True
    contact_ids:list[str]=Field(default_factory=list,max_length=10)
    authorized:Literal[True]

class ResponseUpdate(Contract):
    status:Literal['ACKNOWLEDGED','CONTACTING_HELP','RESOLVED']
    message:str=Field(min_length=5,max_length=600)

class AdvisoryRequest(Contract):
    destination:Literal['All','Zanzibar','Dar es Salaam','Arusha','Moshi']
    category:Literal['travel','weather','park','road']
    severity:Literal['info','warning','critical']
    title:str=Field(min_length=5,max_length=160)
    detail:str=Field(min_length=10,max_length=1500)
    source_url:str=Field(max_length=500,pattern=r'^https://[^\s]+$')
    expires_at:datetime
    is_demo:bool=False

class Subscribe(Contract):
    destinations:list[Literal['Zanzibar','Dar es Salaam','Arusha','Moshi']]=Field(max_length=4)
    enabled:bool

def forecast(destination):
    if destination not in DESTINATIONS:raise HTTPException(422,'Unknown destination')
    old=_weather_cache.get(destination)
    if old and time.monotonic()-old[0]<600:return old[1]
    lat,lng=DESTINATIONS[destination]
    try:
        response=httpx.get('https://api.open-meteo.com/v1/forecast',params={'latitude':lat,'longitude':lng,'current':'temperature_2m,weather_code,wind_speed_10m','daily':'precipitation_probability_max,wind_speed_10m_max,weather_code','forecast_days':2,'timezone':'Africa/Dar_es_Salaam'},timeout=6)
        response.raise_for_status();payload=response.json();current=payload['current'];daily=payload['daily']
        temperature=float(current['temperature_2m']);wind=float(current['wind_speed_10m']);rain=int(daily['precipitation_probability_max'][0]);code=int(daily['weather_code'][0])
        if not all(math.isfinite(n) for n in [temperature,wind,rain]):raise ValueError()
        cautions=[]
        if rain>=70:cautions.append('High forecast rain probability. Review outdoor plans and official warnings.')
        if float(daily['wind_speed_10m_max'][0])>=40:cautions.append('Strong winds forecast. Confirm marine and outdoor activities with the provider.')
        if code>=95:cautions.append('Thunderstorms forecast. Consult official weather warnings before outdoor travel.')
        result={'status':'available','destination':destination,'temperature_c':temperature,'wind_kmh':wind,'rain_probability':rain,'model_time':current['time'],'retrieved_at':now(),'cautions':cautions,'source':'Open-Meteo forecast model','source_url':'https://open-meteo.com/','official_warning':False}
        _weather_cache[destination]=(time.monotonic(),result);return result
    except (httpx.HTTPError,ValueError,KeyError,TypeError,IndexError):
        if old:return {**old[1],'status':'stale','cautions':[],'notice':'Forecast refresh failed. Previously retrieved data may be out of date.'}
        return {'status':'unavailable','destination':destination,'cautions':[],'source_url':'https://meteo.go.tz/alerts','notice':'Forecast unavailable. Check official weather warnings.'}

def safety_center(db,user):
    require_role(user,'traveler','ops','superadmin')
    if user.role=='traveler':
        incidents=rows(db,Incident,traveler_id=user.id)
        live=location_dict(db.scalar(select(LiveLocation).where(LiveLocation.traveler_id==user.id)))
        contacts=[base_dict(c) for c in rows(db,Contact,traveler_id=user.id)]
    else:
        incidents=list(db.scalars(select(Incident).join(User,User.id==Incident.traveler_id).where(User.organization_id==user.organization_id)))
        live=None;contacts=[]
    result=[]
    for incident in sorted(incidents,key=lambda i:i.created_at,reverse=True):
        data=base_dict(incident)
        data['updates']=[base_dict(u) for u in rows(db,AssistanceUpdate,incident_id=incident.id)]
        if user.role!='traveler':
            traveler=db.get(User,incident.traveler_id)
            data['traveler_name']=traveler.display_name
            data['live_location']=location_dict(db.scalar(select(LiveLocation).where(LiveLocation.traveler_id==traveler.id)))
        result.append(data)
    return {'location':live,'contacts':contacts,'incidents':result,'emergency_contacts':EMERGENCY_CONTACTS,'official_sources':OFFICIAL_SOURCES,'emergency_services_dispatched':False}

def register_safety(app,database,identity):
    @app.post('/api/safety/location/start')
    def start(body:LocationStart,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler');stop_location(db,user.id)
        point=db.scalar(select(LiveLocation).where(LiveLocation.traveler_id==user.id).with_for_update())
        if not point:point=record(db,LiveLocation(traveler_id=user.id,enabled=False))
        point.trip_tracking=body.share_with_operations
        point.consent_key=secrets.token_urlsafe(24)
        return {'sharing_id':point.consent_key}

    @app.post('/api/safety/location')
    def location(body:LocationUpdate,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler')
        captured=body.captured_at
        if not captured.tzinfo:raise HTTPException(422,'Location timestamp must include a timezone')
        age=(datetime.now(timezone.utc)-captured).total_seconds()
        if age < -30 or age>120:raise HTTPException(422,'Location fix is too old or in the future. Request a fresh location')
        point=db.scalar(select(LiveLocation).where(LiveLocation.traveler_id==user.id).with_for_update())
        if not point or not point.consent_key or not secrets.compare_digest(point.consent_key,body.sharing_id):raise HTTPException(409,'Location sharing was stopped or restarted. Enable it again to share a new location')
        if point.captured_at and captured<=datetime.fromisoformat(point.captured_at):
            return {'location':location_dict(point)}
        point.enabled=True;point.lat=body.lat;point.lng=body.lng;point.accuracy_m=body.accuracy_m;point.captured_at=captured.isoformat();point.expires_at=(captured+timedelta(seconds=120)).isoformat()
        db.flush();return {'location':location_dict(point)}

    @app.post('/api/safety/location/stop')
    def stop(body:Authorization,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler');stop_location(db,user.id)
        return {'location':{'enabled':False,'status':'not_sharing'}}

    @app.get('/api/safety/tracking')
    def tracking(user=Depends(identity),db=Depends(database)):
        require_role(user,'ops','superadmin')
        positions=list(db.execute(select(LiveLocation,User).join(User,User.id==LiveLocation.traveler_id).where(User.organization_id==user.organization_id,User.role=='traveler',LiveLocation.enabled==True,LiveLocation.trip_tracking==True)))
        travelers=[]
        for point,traveler in positions:
            if active_location(point):
                public_point={key:getattr(point,key) for key in ['lat','lng','accuracy_m','captured_at','expires_at']}
                travelers.append({'traveler_id':traveler.id,'traveler_name':traveler.display_name,'location':public_point})
        return {'travelers':travelers,'refreshed_at':now(),'refresh_seconds':5}

    @app.get('/api/safety/center')
    def center(user=Depends(identity),db=Depends(database)):
        return safety_center(db,user)

    @app.post('/api/safety/sos',status_code=201)
    def sos(body:SOSRequest,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler')
        scene=None
        if body.include_location:
            point=db.scalar(select(LiveLocation).where(LiveLocation.traveler_id==user.id))
            if not active_location(point):raise HTTPException(409,'No fresh shared location. Enable location or send without a location')
            scene={key:getattr(point,key) for key in ['lat','lng','accuracy_m','captured_at']}
        contacts=[]
        for contact_id in set(body.contact_ids):
            contact=db.get(Contact,contact_id)
            if not contact or contact.traveler_id!=user.id or not contact.consent:raise HTTPException(403,'Contact is not authorized')
            contacts.append(contact)
        incident=record(db,Incident(traveler_id=user.id,journey_id=None,status='OPEN',message=body.message,location=scene))
        operators=list(db.scalars(select(User).where(User.organization_id==user.organization_id,User.role.in_(['ops','superadmin']))))
        for operator in operators:
            db.add(Notification(user_id=operator.id,text=f'Assistance request {incident.id}: review the safety desk.'))
        for contact in contacts:
            message='SAFARI OS assistance request: '+body.message+(f' Shared incident location: {scene["lat"]},{scene["lng"]}.' if scene else '')+' Contact the traveler. Emergency dispatch has not been confirmed.'
            record(db,Communication(organization_id=user.organization_id,direction='outbound',channel='sms',mode=settings.at_mode,status='QUEUED',text=message,recipient=contact.phone))
        return {'incident':base_dict(incident),'contacts_queued':len(contacts),'operations_notified':bool(operators),'emergency_services_dispatched':False}

    @app.post('/api/safety/assistance/{incident_id}/respond')
    def respond(incident_id:str,body:ResponseUpdate,user=Depends(identity),db=Depends(database)):
        require_role(user,'ops','superadmin')
        incident=db.get(Incident,incident_id);traveler=db.get(User,incident.traveler_id) if incident else None
        if not traveler or traveler.organization_id!=user.organization_id:raise HTTPException(404,'Incident not found')
        if incident.status=='RESOLVED':raise HTTPException(409,'Incident is already resolved')
        incident.status=body.status
        update=record(db,AssistanceUpdate(incident_id=incident.id,operator_id=user.id,status=body.status,message=body.message))
        db.add(Notification(user_id=traveler.id,text='Assistance update: '+body.message))
        return {'update':base_dict(update),'emergency_services_dispatched':False}

    @app.get('/api/safety/feed')
    def feed(user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler','ops','superadmin')
        subscription=db.scalar(select(AdvisorySubscription).where(AdvisorySubscription.traveler_id==user.id))
        current=datetime.now(timezone.utc)
        alerts=[base_dict(a) for a in db.scalars(select(Advisory).where(Advisory.organization_id==user.organization_id).order_by(Advisory.created_at.desc())) if datetime.fromisoformat(a.expires_at)>current]
        return {'advisories':alerts,'subscription':base_dict(subscription) if subscription else {'enabled':False,'destinations':[]},'official_sources':OFFICIAL_SOURCES,'polled_at':now(),'push_mode':'in-app polling; optional browser notifications while the page is open'}

    @app.post('/api/safety/subscriptions')
    def subscribe(body:Subscribe,user=Depends(identity),db=Depends(database)):
        require_role(user,'traveler')
        subscription=db.scalar(select(AdvisorySubscription).where(AdvisorySubscription.traveler_id==user.id))
        if not subscription:subscription=record(db,AdvisorySubscription(traveler_id=user.id,destinations=[],enabled=False))
        subscription.destinations=list(dict.fromkeys(body.destinations));subscription.enabled=body.enabled
        return {'subscription':base_dict(subscription)}

    @app.post('/api/safety/advisories',status_code=201)
    def advisory(body:AdvisoryRequest,user=Depends(identity),db=Depends(database)):
        require_role(user,'ops','superadmin')
        expiry=body.expires_at
        if not expiry.tzinfo or not datetime.now(timezone.utc)<expiry<=datetime.now(timezone.utc)+timedelta(days=14):raise HTTPException(422,'Advisories must expire within the next 14 days with a timezone')
        alert=record(db,Advisory(organization_id=user.organization_id,**{**body.model_dump(),'expires_at':expiry.isoformat()}))
        for subscription in db.scalars(select(AdvisorySubscription).join(User,User.id==AdvisorySubscription.traveler_id).where(User.organization_id==user.organization_id,AdvisorySubscription.enabled==True)):
            if body.destination=='All' or body.destination in subscription.destinations:
                db.add(Notification(user_id=subscription.traveler_id,text=('DEMO: ' if body.is_demo else '')+body.title))
        return {'advisory':base_dict(alert)}

    @app.get('/api/travel/weather')
    def weather(destination:str='Zanzibar',user=Depends(identity)):
        return forecast(destination)
