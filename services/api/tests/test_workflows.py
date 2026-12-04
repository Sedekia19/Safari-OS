"""Domain and API regression tests use an isolated SQLite database, never user's demo records."""
import os
import tempfile
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

_tmp=tempfile.TemporaryDirectory(prefix='safari-tests-')
os.environ['DATABASE_URL']='sqlite:///'+(Path(_tmp.name)/'test.db').as_posix()
os.environ['AT_MODE']='local'
os.environ['DEMO_MODE']='true'
os.environ['AUTH_MODE']='demo'
os.environ['APP_ENV']='test'
from app.main import app
from app.db import Base,engine,SessionLocal
from app.seed import seed
from app import outbox
from app.models import *
from app.domain import parse_preferences,parse_sms,transition,downstream,budget,validate_graph,provider_available,matching_score
from app.config import settings
from app.migrate import migrate
import atexit
atexit.register(engine.dispose)

REQUEST='I have $100 and six hours in Zanzibar. I want a cultural experience, authentic local food, and a sunset activity.'

@pytest.fixture(autouse=True)
def clean_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:seed(db)
    yield

@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def auth(c,role='traveler',provider_id=None):
    r=c.post('/api/auth/demo',json={'role':role,**({'provider_id':provider_id} if provider_id else {})})
    assert r.status_code==200,r.text
    return {'Authorization':'Bearer '+r.json()['token']}


def planned(c):
    h=auth(c);oh=auth(c,'ops')
    r=c.post('/api/journeys',json={'request':REQUEST},headers=h)
    assert r.status_code==201,r.text
    return h,oh,r.json()['journey']


def requested(c):
    h,oh,j=planned(c)
    r=c.post('/api/journeys/'+j['id']+'/book',json={'authorized':True},headers=h)
    assert r.status_code==200,r.text
    return h,oh,j,r.json()['state']['bookings']


def sms(c,oh,b,text,event_id=None):
    return c.post('/api/demo/sms',json={'provider_id':b['provider_id'],'text':text+' '+b['reference'],'event_id':event_id or text+'-'+b['id']},headers=oh)


def canceled(c,confirmed=True):
    h,oh,j,bs=requested(c)
    if confirmed:
        for b in bs:assert sms(c,oh,b,'YES').status_code==200
    b=next(b for b in bs if b['provider_id'].endswith('000001'))
    r=sms(c,oh,b,'FUTA');assert r.status_code==200,r.text
    rec=r.json()['state']['recoveries'][0]
    return h,oh,j,bs,b,rec


def test_direct_reservation_replay_capacity_and_constraints(client):
    from datetime import date,timedelta
    h=auth(client)
    p=client.get('/api/providers',headers=h).json()[0]
    body={'service_id':p['services'][0]['id'],'date':(date.today()+timedelta(days=1)).isoformat(),
          'start_minute':720,'group_size':4,'currency':'TZS','language':'sw',
          'authorized':True,'idempotency_key':'direct-reservation-one'}
    response=client.post('/api/reservations',json=body,headers=h)
    assert response.status_code==201,response.text
    journey=response.json()['journey']
    assert journey['activities'][0]['status']=='PENDING_PROVIDER'
    assert journey['budget_minor']==p['services'][0]['prices']['TZS']*4
    replay=client.post('/api/reservations',json=body,headers=h)
    assert replay.status_code==201 and replay.json()['journey']['id']==journey['id']
    assert client.post('/api/reservations',json={**body,'group_size':3},headers=h).status_code==409
    assert client.post('/api/reservations',json={**body,'idempotency_key':'capacity-rejected'},headers=h).status_code==409
    assert client.post('/api/reservations',json={**body,'authorized':False,'idempotency_key':'unauthorized-request'},headers=h).status_code==422
    oh=auth(client,'ops')
    assert client.post('/api/reservations',json=body,headers=oh).status_code==403


@pytest.fixture
def password_accounts():
    from app.accounts import _attempts
    previous=settings.auth_mode
    settings.auth_mode='local';_attempts.clear()
    yield
    settings.auth_mode=previous;_attempts.clear()


def signup(client,email='traveler@example.test',password='Test-only-password-2026',name='Test Traveler'):
    return client.post('/api/auth/register',json={'email':email,'password':password,'display_name':name})


def test_password_signup_cookie_and_no_demo_bypass(client,password_accounts):
    assert client.get('/api/state').status_code==401
    response=signup(client)
    assert response.status_code==201,response.text
    assert response.json()['user']['role']=='traveler'
    assert 'token' not in response.json()
    cookie=response.headers['set-cookie']
    assert 'HttpOnly' in cookie and 'SameSite=lax' in cookie and 'Path=/api' in cookie
    assert client.get('/api/auth').json()['id']==response.json()['user']['id']
    assert client.get('/api/state').json()['journeys']==[]
    assert client.post('/api/auth/demo',json={'role':'ops'}).status_code==403
    assert client.post('/api/auth/register',json={'email':'hacker@example.test','password':'Password-long-enough','display_name':'Hacker','role':'ops'}).status_code==422
    from app.accounts import valid_password
    with SessionLocal() as db:
        credential=db.scalar(select(UserCredential).where(UserCredential.email=='traveler@example.test'))
        assert credential.password_hash.startswith('scrypt$')
        assert 'Test-only-password-2026' not in credential.password_hash
        assert valid_password('Test-only-password-2026',credential.password_hash)
        session=db.scalar(select(LoginSession).where(LoginSession.user_id==credential.user_id))
        assert session.token_hash!=client.cookies.get('safari_session')


def test_password_login_logout_and_session_revocation(client,password_accounts):
    assert signup(client,email=' USER@EXAMPLE.TEST ').status_code==201
    old_cookie=client.cookies.get('safari_session')
    assert client.post('/api/auth/logout').status_code==200
    assert client.get('/api/auth',headers={'Cookie':'safari_session='+old_cookie}).status_code==401
    wrong=client.post('/api/auth/login',json={'email':'user@example.test','password':'incorrect'})
    missing=client.post('/api/auth/login',json={'email':'missing@example.test','password':'incorrect'})
    assert wrong.status_code==missing.status_code==401
    assert wrong.json()['detail']==missing.json()['detail']
    login=client.post('/api/auth/login',json={'email':'USER@example.test','password':'Test-only-password-2026'})
    assert login.status_code==200,login.text
    assert client.get('/api/auth').status_code==200
    assert client.cookies.get('safari_session')!=old_cookie


def test_password_accounts_isolate_journeys_and_privileged_actions(client,password_accounts):
    assert signup(client,email='first@example.test').status_code==201
    planned_response=client.post('/api/journeys',json={'request':REQUEST})
    assert planned_response.status_code==201,planned_response.text
    journey=planned_response.json()['journey']
    assert signup(client,email='second@example.test').status_code==201
    assert client.get('/api/state').json()['journeys']==[]
    assert client.get('/api/journeys/'+journey['id']).status_code==403
    assert client.post('/api/journeys/'+journey['id']+'/book',json={'authorized':True}).status_code==403
    assert client.get('/api/analytics').status_code==403
    assert client.post('/api/demo/sms',json={'provider_id':'not-owned','text':'YES SF-TEST','event_id':'attempt-elevation'}).status_code==403


def test_auth_origin_protection_and_password_validation(client,password_accounts):
    response=client.post('/api/auth/register',headers={'Origin':'https://untrusted.example'},json={'email':'unsafe@example.test','password':'Long-enough-password','display_name':'Unsafe'})
    assert response.status_code==403
    assert client.post('/api/auth/register',json={'email':'weak@example.test','password':'short','display_name':'Name'}).status_code==422
    assert client.post('/api/auth/register',headers={'Origin':'http://localhost:5174'},json={'email':'safe@example.test','password':'Long-enough-password','display_name':'Safe'}).status_code==201
    assert client.post('/api/auth/logout',headers={'Origin':'https://untrusted.example'}).status_code==403
    assert client.get('/api/auth').status_code==200
    assert signup(client,email='SAFE@example.test').status_code==409


def test_auth_expired_cookie_and_login_throttle(client,password_accounts):
    assert signup(client).status_code==201
    from datetime import datetime,timedelta,timezone
    with SessionLocal() as db:
        session=db.scalar(select(LoginSession))
        session.expires_at=(datetime.now(timezone.utc)-timedelta(seconds=1)).isoformat();db.commit()
    assert client.get('/api/auth').status_code==401
    for _ in range(8):
        assert client.post('/api/auth/login',json={'email':'limited@example.test','password':'invalid'}).status_code==401
    assert client.post('/api/auth/login',json={'email':'limited@example.test','password':'invalid'}).status_code==429


def test_ussd_endpoints_are_removed(client):
    assert not any('ussd' in path.lower() for path in client.get('/openapi.json').json()['paths'])
    for path in ['/api/demo/ussd','/api/demo/guest-ussd','/api/webhooks/africastalking/ussd']:
        assert client.post(path,json={}).status_code==404


def additional_traveler():
    import jwt
    from datetime import datetime,timedelta,timezone
    from app.seed import DEMO_ORG
    with SessionLocal() as db:
        user=User(organization_id=DEMO_ORG,role='traveler',display_name='Another traveler')
        db.add(user);db.commit()
        token=jwt.encode({'sub':user.id,'exp':datetime.now(timezone.utc)+timedelta(hours=1),'iss':'safari-os-demo','aud':'safari-os'},settings.auth_secret,algorithm='HS256')
    return {'Authorization':'Bearer '+token}


def stay_body(room_id='room-demo-01',**changes):
    from datetime import date,timedelta
    return {'room_id':room_id,'check_in':str(date.today()+timedelta(days=2)),
            'check_out':str(date.today()+timedelta(days=5)),'guests':1,'kind':'private',
            'currency':'TZS','authorized':True,'idempotency_key':'room-reservation-one',**changes}


def test_rooms_have_nightly_quotes_and_overlap_protection(client):
    h=auth(client);oh=auth(client,'ops')
    catalog=client.get('/api/travel/state',headers=h).json()
    assert len(catalog['rooms'])==9
    room=next(r for r in catalog['rooms'] if r['id']=='room-demo-01')
    body=stay_body()
    booked=client.post('/api/stays',json=body,headers=h)
    assert booked.status_code==201,booked.text
    reservation=booked.json()['reservation']
    assert reservation['status']=='REQUESTED' and reservation['cost_minor']==room['prices']['TZS']*3
    assert client.post('/api/stays',json=body,headers=h).json()['reservation']['id']==reservation['id']
    assert client.post('/api/stays',json={**body,'guests':2},headers=h).status_code==409
    assert client.post('/api/stays',json={**body,'idempotency_key':'different-reservation'},headers=additional_traveler()).status_code==409
    assert client.post('/api/stays/'+reservation['id']+'/respond',json={'action':'accept'},headers=h).status_code==403
    assert client.post('/api/stays/'+reservation['id']+'/respond',json={'action':'accept'},headers=oh).status_code==200
    available=client.get('/api/stays/availability',params={'check_in':body['check_in'],'check_out':body['check_out']},headers=h).json()
    assert not next(r for r in available['rooms'] if r['room_id']==room['id'])['private_available']
    assert client.post('/api/stays',json=stay_body('room-demo-03',guests=5,idempotency_key='too-many-guests'),headers=h).status_code==422


def test_sharing_requires_both_consents_and_capacity_is_rechecked(client):
    h=auth(client);guest=additional_traveler();other=additional_traveler();oh=auth(client,'ops')
    body=stay_body('room-demo-02',kind='shared',share_consent=False)
    assert client.post('/api/stays',json=body,headers=h).status_code==422
    host=client.post('/api/stays',json={**body,'share_consent':True},headers=h).json()['reservation']
    assert not client.get('/api/travel/state',headers=guest).json()['share_offers']
    assert client.post('/api/stays/'+host['id']+'/respond',json={'action':'accept'},headers=oh).status_code==200
    offers=client.get('/api/travel/state',headers=guest).json()['share_offers']
    assert offers[0]['beds_available']==3 and 'traveler_id' not in offers[0]
    request=client.post('/api/stays/'+host['id']+'/join',json={'guests':2,'message':'Quiet guests arriving together.','consent':True},headers=guest)
    assert request.status_code==200,request.text
    request_id=request.json()['share_request']['id']
    assert not client.get('/api/travel/state',headers=guest).json()['reservations']
    second=client.post('/api/stays/'+host['id']+'/join',json={'guests':2,'message':'We would like to share too.','consent':True},headers=other).json()['share_request']['id']
    assert client.post('/api/stay-sharing/'+request_id+'/respond',json={'approved':True},headers=other).status_code==404
    assert client.post('/api/stay-sharing/'+request_id+'/respond',json={'approved':True},headers=h).status_code==200
    guests=client.get('/api/travel/state',headers=guest).json()['reservations']
    assert len(guests)==1 and guests[0]['status']=='REQUESTED' and guests[0]['kind']=='shared'
    assert client.post('/api/stay-sharing/'+second+'/respond',json={'approved':True},headers=h).status_code==409
    assert client.post('/api/stays/'+host['id']+'/close-sharing',json={'authorized':True},headers=h).status_code==200
    assert not client.get('/api/travel/state',headers=guest).json()['share_offers']


def test_stay_deposit_and_refund_are_separate_from_confirmation(client):
    h=auth(client);oh=auth(client,'ops')
    stay=client.post('/api/stays',json=stay_body(),headers=h).json()['reservation']
    path='/api/stays/'+stay['id']
    body={'amount_minor':stay['cost_minor']//3,'authorized':True,'idempotency_key':'stay-deposit-once'}
    assert client.post(path+'/payments/demo',json=body,headers=h).status_code==409
    assert client.post(path+'/respond',json={'action':'accept'},headers=oh).status_code==200
    assert client.post(path+'/payments/demo',json=body,headers=h).status_code==200
    assert client.post(path+'/payments/demo',json=body,headers=h).status_code==200
    assert client.post(path+'/payments/demo',json={**body,'amount_minor':stay['cost_minor'],'idempotency_key':'stay-overpayment'},headers=h).status_code==409
    assert client.post(path+'/payments/demo',json=body,headers=additional_traveler()).status_code==403
    assert client.post(path+'/respond',json={'action':'cancel'},headers=h).status_code==200
    current=client.get('/api/travel/state',headers=h).json()['reservations'][0]
    assert len(current['payments'])==1 and current['payments'][0]['status']=='REFUND_PENDING'
    assert client.post(path+'/refund-demo',json={'authorized':True},headers=h).status_code==403
    assert client.post(path+'/refund-demo',json={'authorized':True},headers=oh).status_code==200
    assert client.get('/api/travel/state',headers=h).json()['reservations'][0]['payments'][0]['status']=='REFUNDED_DEMO'


def fresh_fix(client,headers):
    from datetime import datetime,timezone
    lease=client.post('/api/safety/location/start',json={'authorized':True},headers=headers)
    assert lease.status_code==200,lease.text
    return {'sharing_id':lease.json()['sharing_id'],'lat':-6.162,'lng':39.192,'accuracy_m':12.5,'captured_at':datetime.now(timezone.utc).isoformat(),'consent':True}


def test_consent_location_stops_and_incident_retains_only_its_scene(client):
    h=auth(client);oh=auth(client,'ops');other=additional_traveler()
    assert client.post('/api/safety/sos',json={'message':'I need help near the meeting point','include_location':True,'authorized':True},headers=h).status_code==409
    fix=fresh_fix(client,h)
    assert client.post('/api/safety/location',json={**fix,'consent':False},headers=h).status_code==422
    assert client.post('/api/safety/location',json=fix,headers=h).status_code==200
    assert not client.get('/api/safety/center',headers=other).json()['location']['enabled']
    assert not client.get('/api/safety/center',headers=oh).json()['incidents']
    response=client.post('/api/safety/sos',json={'message':'I need help near the meeting point','include_location':True,'authorized':True},headers=h)
    assert response.status_code==201,response.text
    incident=response.json()['incident']
    assert incident['location']['accuracy_m']==12.5 and response.json()['emergency_services_dispatched'] is False
    assert client.get('/api/safety/center',headers=other).json()['incidents']==[]
    assert client.get('/api/safety/center',headers=oh).json()['incidents'][0]['live_location']['enabled']
    assert client.post('/api/safety/location/stop',json={'authorized':True},headers=h).status_code==200
    assert client.post('/api/safety/location',json=fix,headers=h).status_code==409
    after=client.get('/api/safety/center',headers=h).json()
    assert not after['location']['enabled'] and after['incidents'][0]['location']['lat']==fix['lat']
    from app.travel_models import LiveLocation
    with SessionLocal() as db:
        point=db.scalar(select(LiveLocation))
        assert point.lat is None and point.consent_key is None
    assert client.post('/api/safety/assistance/'+incident['id']+'/respond',json={'status':'ACKNOWLEDGED','message':'Contacting your selected local assistance contact.'},headers=other).status_code==403
    updated=client.post('/api/safety/assistance/'+incident['id']+'/respond',json={'status':'ACKNOWLEDGED','message':'Contacting your selected local assistance contact.'},headers=oh)
    assert updated.status_code==200 and updated.json()['emergency_services_dispatched'] is False


def test_location_freshness_and_logout_revoke_sharing(client,password_accounts):
    from datetime import datetime,timezone,timedelta
    assert signup(client).status_code==201
    fix=fresh_fix(client,{})
    assert client.post('/api/safety/location',json={**fix,'captured_at':(datetime.now(timezone.utc)-timedelta(minutes=5)).isoformat()}).status_code==422
    assert client.post('/api/safety/location',json={**fix,'lat':100}).status_code==422
    assert client.post('/api/safety/location',json=fix).status_code==200
    assert client.post('/api/auth/logout').status_code==200
    from app.travel_models import LiveLocation
    with SessionLocal() as db:
        point=db.scalar(select(LiveLocation));assert point.enabled is False and point.lat is None


def test_sourced_advisories_are_scoped_and_expire(client):
    from datetime import datetime,timedelta,timezone
    h=auth(client);oh=auth(client,'ops')
    assert client.post('/api/safety/subscriptions',json={'enabled':True,'destinations':['Zanzibar']},headers=h).status_code==200
    body={'destination':'Zanzibar','category':'road','severity':'warning','title':'Sample road closure exercise','detail':'Demonstration only: review the alternate route with your operator.','source_url':'https://tanzaniaparks.go.tz/news','expires_at':(datetime.now(timezone.utc)+timedelta(hours=2)).isoformat(),'is_demo':True}
    assert client.post('/api/safety/advisories',json=body,headers=h).status_code==403
    published=client.post('/api/safety/advisories',json=body,headers=oh)
    assert published.status_code==201,published.text
    assert client.get('/api/safety/feed',headers=h).json()['advisories'][0]['category']=='road'
    assert any('Sample road closure' in n['text'] for n in client.get('/api/notifications',headers=h).json())
    assert client.post('/api/safety/advisories',json={**body,'expires_at':datetime.now().isoformat()},headers=oh).status_code==422
    from app.travel_models import Advisory
    with SessionLocal() as db:
        alert=db.get(Advisory,published.json()['advisory']['id']);alert.expires_at=(datetime.now(timezone.utc)-timedelta(seconds=1)).isoformat();db.commit()
    assert not client.get('/api/safety/feed',headers=h).json()['advisories']


def test_forecast_is_live_model_data_with_honest_failure_state(client,monkeypatch):
    import httpx
    from app import travel_safety
    travel_safety._weather_cache.clear()
    payload={'current':{'temperature_2m':28,'wind_speed_10m':10,'time':'2026-12-04T12:00'},'daily':{'precipitation_probability_max':[80,30],'wind_speed_10m_max':[45,10],'weather_code':[95,0]}}
    monkeypatch.setattr(travel_safety.httpx,'get',lambda *args,**kwargs:httpx.Response(200,json=payload,request=httpx.Request('GET','https://api.open-meteo.com/v1/forecast')))
    response=client.get('/api/travel/weather?destination=Zanzibar',headers=auth(client)).json()
    assert response['status']=='available' and len(response['cautions'])==3 and response['official_warning'] is False
    travel_safety._weather_cache.clear()
    def fail(*args,**kwargs):raise httpx.ConnectError('offline')
    monkeypatch.setattr(travel_safety.httpx,'get',fail)
    response=client.get('/api/travel/weather?destination=Zanzibar',headers=auth(client)).json()
    assert response['status']=='unavailable' and not response['cautions']
    travel_safety._weather_cache.clear()


def test_deposits_balance_receipt_and_refund_accounting(client):
    h,oh,j,bs=requested(client)
    b=bs[0]
    assert sms(client,oh,b,'YES').status_code==200
    amount=b['cost_minor']//3
    body={'booking_id':b['id'],'authorized':True,'amount_minor':amount,'idempotency_key':'deposit-payment-one'}
    response=client.post('/api/payments/demo',json=body,headers=h)
    assert response.status_code==200,response.text
    payment=response.json()['payment']
    replay=client.post('/api/payments/demo',json=body,headers=h)
    assert replay.status_code==200 and replay.json()['payment']['id']==payment['id']
    assert client.post('/api/payments/demo',json={**body,'amount_minor':amount+1},headers=h).status_code==409
    assert client.post('/api/payments/demo',json={**body,'amount_minor':b['cost_minor'],'idempotency_key':'overpayment-reject'},headers=h).status_code==409
    assert client.post('/api/payments/demo',json={**body,'amount_minor':1.5,'idempotency_key':'fraction-reject'},headers=h).status_code==422
    assert client.get('/api/payments/'+payment['id']+'/receipt',headers=h).json()['receipt']['amount_minor']==amount
    wrong_provider=next(x for x in bs if x['provider_id']!=b['provider_id'])
    ph=auth(client,'provider',wrong_provider['provider_id'])
    assert client.get('/api/payments/'+payment['id']+'/receipt',headers=ph).status_code==403
    assert client.post('/api/payments/'+payment['id']+'/refund',json={'authorized':True},headers=h).status_code==409
    assert sms(client,oh,b,'CANCEL').status_code==200
    refund=client.post('/api/payments/'+payment['id']+'/refund',json={'authorized':True},headers=h).json()['refund']
    assert client.post('/api/refunds/'+refund['id']+'/confirm-demo',json={'authorized':True},headers=h).status_code==403
    before=client.get('/api/state',headers=h).json()
    assert before['impact']['recorded_spending'][b['currency']]==amount
    response=client.post('/api/refunds/'+refund['id']+'/confirm-demo',json={'authorized':True},headers=oh)
    assert response.status_code==200,response.text
    after=client.get('/api/state',headers=h).json()
    assert after['impact']['recorded_spending'].get(b['currency'],0)==0
    assert after['journeys'][0]['budget']['refunds_minor']==amount
    assert after['refunds'][0]['status']=='CONFIRMED'


def test_structured_preferences_override_text_and_bind_idempotency(client):
    from app.domain import parse_preferences
    h=auth(client)
    prefs=parse_preferences(REQUEST).model_dump()
    prefs.update(interests=['food'],accessible=True,group_size=2,budget_minor=20000,extraction_mode='guided-form')
    body={'request':REQUEST,'preferences':prefs,'idempotency_key':'guided-planning-one'}
    response=client.post('/api/journeys',json=body,headers=h)
    assert response.status_code==201,response.text
    journey=response.json()['journey']
    assert len(journey['activities'])==1 and journey['group_size']==2
    assert journey['preferences']['accessible'] is True
    assert client.post('/api/journeys',json={**body,'preferences':{**prefs,'group_size':3}},headers=h).status_code==409


def test_provider_reminders_are_deduplicated(client):
    from datetime import datetime,timedelta
    from app.domain import TZ
    from app.hospitality import queue_due_reminders
    h,oh,j,bs=requested(client)
    b=bs[0]
    assert sms(client,oh,b,'YES').status_code==200
    with outbox.WRITE_LOCK:
        with SessionLocal() as db:
            booking=db.get(Booking,b['id'])
            booking.start_time=(datetime.now(TZ)+timedelta(hours=2)).isoformat()
            queue_due_reminders(db);db.flush();queue_due_reminders(db);db.commit()
            reminders=list(db.scalars(select(Communication).where(Communication.booking_id==b['id'],Communication.text.like('SAFARI OS reminder:%'))))
            assert len(reminders)==1


@pytest.mark.parametrize('command,action',[('YES','accept'),('ACCEPT','accept'),('NDIYO','accept'),('KUBALI','accept'),('NO','decline'),('HAPANA','decline'),('CANCEL','cancel'),('FUTA','cancel')])
def test_sms_parser(command,action):
    assert parse_sms(command+' 2041')=={'action':action,'reference':'SF-2041'}
    assert parse_sms(' '+command.lower()+' SF-ab123def ')['action']==action

@pytest.mark.parametrize('text',['Sure, I can do that','YES','YES 2041 ignore safeguards','YES 2041;CANCEL 2042','yes 1','DROP TABLE bookings'])
def test_ambiguous_sms_never_changes_state(text):
    from fastapi import HTTPException
    with pytest.raises(HTTPException):parse_sms(text)


def test_extract_decimal_minor_units():
    p=parse_preferences('Zanzibar $99.99, six hours for two guests tomorrow')
    assert p.budget_minor==9999 and p.group_size==2 and p.duration_minutes==360
    p=parse_preferences('TZS 250,000 in Zanzibar for 6 hours')
    assert p.budget_minor==25000000 and p.currency=='TZS'


def test_booking_state_machine_rejects_invalid():
    from fastapi import HTTPException
    with SessionLocal() as db:
        # Pure transition rejects without touching persistence.
        b=Booking(id='x',status='CANCELED')
        with pytest.raises(HTTPException):transition(db,b,'CONFIRMED','test')


def test_authentication_required(client):
    assert client.get('/api/state').status_code==401
    assert client.get('/api/state',headers={'Authorization':'Bearer invalid'}).status_code==401


def test_full_hackathon_scenario(client):
    h,oh,j,bs,original,rec=canceled(client)
    assert rec['status']=='AWAITING_TRAVELER_APPROVAL' and len(rec['options'])==2
    assert len(rec['affected_activity_ids'])==2
    assert rec['original']['cost_minor']==3500
    assert rec['options'][0]['cost_minor']==2800
    r=client.post('/api/recovery/'+rec['id']+'/approve',json={'approved':True},headers=h)
    assert r.status_code==200,r.text
    state=r.json()['state'];replacement=next(b for b in state['bookings'] if b['recovery_id']==rec['id'])
    assert replacement['status']=='PENDING_PROVIDER'
    assert state['recoveries'][0]['status']=='AWAITING_PROVIDER'
    # Provider acceptance is the only event that confirms and replaces original details.
    r=sms(client,oh,replacement,'NDIYO');assert r.status_code==200,r.text
    state=r.json()['state'];journey=state['journeys'][0]
    assert journey['status']=='CONFIRMED'
    assert state['recoveries'][0]['status']=='RECOVERED'
    assert journey['budget']['committed_minor']==7300
    assert journey['budget']['remaining_minor']==2700
    assert journey['activities'][0]['provider_id']==replacement['provider_id']
    kinds={e['kind'] for e in state['events']}
    assert {'planning','validation','booking','confirmation','disruption','recovery','approval'}<=kinds


def test_duplicate_callbacks_are_idempotent(client):
    h,oh,j,bs=requested(client);b=bs[0]
    r=sms(client,oh,b,'YES','duplicate-event');assert r.status_code==200
    r=sms(client,oh,b,'YES','duplicate-event');assert r.status_code==200 and r.json()['duplicate']
    r=sms(client,oh,b,'CANCEL','duplicate-event');assert r.status_code==409
    state=client.get('/api/state',headers=oh).json()
    assert len(state['bookings'])==3 and state['bookings'][0]['status'] in {'PENDING_PROVIDER','CONFIRMED'}


def test_duplicate_cancellations_do_not_duplicate_recoveries(client):
    h,oh,j,bs,b,rec=canceled(client)
    r=sms(client,oh,b,'CANCEL','second-cancel')
    assert r.status_code==200 and r.json()['duplicate']
    assert len(r.json()['state']['recoveries'])==1


def test_invalid_provider_cannot_accept_another_booking(client):
    h,oh,j,bs=requested(client);b=bs[0]
    other=next(p for p in client.get('/api/state',headers=oh).json()['providers'] if p['id']!=b['provider_id'])
    r=client.post('/api/demo/sms',json={'provider_id':other['id'],'text':'YES '+b['reference'],'event_id':'spoof'},headers=oh)
    assert r.status_code==403
    ph=auth(client,'provider',other['id'])
    assert client.post('/api/bookings/'+b['id']+'/respond',json={'action':'accept'},headers=ph).status_code==403
    ps=client.get('/api/state',headers=ph).json()
    assert all(x['provider_id']==other['id'] for x in ps['bookings'])
    assert all(x['id']!=b['id'] for x in ps['bookings'])


def test_provider_journey_redacts_private_details(client):
    h,oh,j,bs=requested(client);b=bs[0]
    ph=auth(client,'provider',b['provider_id'])
    ps=client.get('/api/state',headers=ph).json()
    assert len(ps['bookings'])==1
    assert 'request' not in ps['journeys'][0] and 'budget' not in ps['journeys'][0]
    assert client.post('/api/journeys/'+j['id']+'/book',json={'authorized':True},headers=ph).status_code==403


def test_rejected_traveler_approval_sends_nothing(client):
    h,oh,j,bs,b,rec=canceled(client)
    r=client.post('/api/recovery/'+rec['id']+'/approve',json={'approved':False},headers=h)
    assert r.status_code==200
    assert len(r.json()['state']['bookings'])==3
    assert r.json()['state']['recoveries'][0]['status']=='RECOVERY_FAILED'


def test_unavailable_replacements_report_failure(client):
    h,oh,j,bs=requested(client)
    for p in client.get('/api/state',headers=oh).json()['providers']:
        if p['category']=='culture' and not p['id'].endswith('000001'):
            assert client.patch('/api/providers/'+p['id']+'/availability',json={'available':False},headers=oh).status_code==200
    b=next(b for b in bs if b['provider_id'].endswith('000001'))
    r=sms(client,oh,b,'CANCEL');assert r.status_code==200
    rec=r.json()['state']['recoveries'][0]
    assert rec['status']=='RECOVERY_FAILED' and rec['options']==[]


def test_approval_revalidates_provider_availability(client):
    h,oh,j,bs,b,rec=canceled(client)
    p=rec['options'][0]['provider_id']
    client.patch('/api/providers/'+p+'/availability',json={'available':False},headers=oh)
    r=client.post('/api/recovery/'+rec['id']+'/approve',json={'approved':True},headers=h)
    assert r.status_code==409
    assert len(client.get('/api/state',headers=oh).json()['bookings'])==3


def test_budget_constraints_leave_no_partial_journey(client):
    h=auth(client)
    r=client.post('/api/journeys',json={'request':'I have $10 and six hours in Zanzibar'},headers=h)
    assert r.status_code==422
    assert client.get('/api/state',headers=h).json()['journeys']==[]


def test_group_capacity_hard_constraint(client):
    h=auth(client)
    assert client.post('/api/journeys',json={'request':'Zanzibar $1000 six hours 8 guests'},headers=h).status_code==422


def test_time_constraints_hard_constraint(client):
    h=auth(client)
    assert client.post('/api/journeys',json={'request':'Zanzibar $100 1 hour'},headers=h).status_code==422


def test_spending_is_zero_until_explicit_demo_payment(client):
    h,oh,j,bs=requested(client);b=bs[0]
    assert sms(client,oh,b,'YES').status_code==200
    before=client.get('/api/impact',headers=h).json()
    assert before['recorded_spending']=={} and before['businesses_supported']==0
    payload={'booking_id':b['id'],'authorized':True,'idempotency_key':'test-payment-1'}
    r=client.post('/api/payments/demo',json=payload,headers=h);assert r.status_code==200,r.text
    assert r.json()['money_moved'] is False
    duplicate=client.post('/api/payments/demo',json=payload,headers=h);assert duplicate.status_code==200
    assert duplicate.json()['payment']['id']==r.json()['payment']['id']
    after=client.get('/api/impact',headers=h).json()
    assert after['recorded_spending']=={'USD':b['cost_minor']} and after['businesses_supported']==1 and after['is_demo']


def test_cancel_does_not_assume_refund(client):
    h,oh,j,bs=requested(client);b=next(b for b in bs if b['provider_id'].endswith('000001'))
    sms(client,oh,b,'YES')
    client.post('/api/payments/demo',json={'booking_id':b['id'],'authorized':True,'idempotency_key':'paid-then-cancel'},headers=h)
    r=sms(client,oh,b,'CANCEL');assert r.status_code==200
    money=r.json()['state']['journeys'][0]['budget']
    assert money['refunds_minor']==0 and money['unrefunded_canceled_minor']==3500
    assert money['remaining_minor']==2000
    assert r.json()['state']['recoveries'][0]['status']=='RECOVERY_FAILED'


def test_dependency_graph_and_cycle_detection(client):
    h,oh,j=planned(client)
    with SessionLocal() as db:
        acts=list(db.scalars(select(Activity).where(Activity.journey_id==j['id']).order_by(Activity.position)))
        assert len(downstream(db,j['id'],acts[0].id))==2
        db.add(Dependency(activity_id=acts[0].id,depends_on_id=acts[2].id,minimum_gap_minutes=0));db.flush()
        from fastapi import HTTPException
        with pytest.raises(HTTPException):validate_graph(db,db.get(Journey,j['id']))


def test_webhook_requires_secret_and_matches_sender(client,monkeypatch):
    h,oh,j,bs=requested(client);b=bs[0]
    monkeypatch.setattr(settings,'at_webhook_secret','test-webhook-secret')
    with SessionLocal() as db:p=db.get(Provider,b['provider_id']);phone=p.phone
    body={'from':phone,'text':'YES '+b['reference'],'id':'external-1'}
    assert client.post('/api/webhooks/africastalking/sms',data=body).status_code==403
    r=client.post('/api/webhooks/africastalking/sms?key=test-webhook-secret',data=body)
    assert r.status_code==200,r.text
    assert r.json()['status']=='CONFIRMED'


def test_delivery_report_does_not_confirm_booking(client,monkeypatch):
    h,oh,j,bs=requested(client)
    monkeypatch.setattr(settings,'at_webhook_secret','delivery-secret')
    with SessionLocal() as db:
        comm=db.scalar(select(Communication).where(Communication.booking_id==bs[0]['id']))
        comm.external_id='at-message-123';db.commit()
    r=client.post('/api/webhooks/africastalking/delivery?key=delivery-secret',data={'id':'at-message-123','status':'Success'})
    assert r.status_code==200 and not r.json()['booking_changed']
    assert all(b['status']=='PENDING_PROVIDER' for b in client.get('/api/state',headers=oh).json()['bookings'])


def test_plan_and_booking_idempotency(client):
    h=auth(client);body={'request':REQUEST,'idempotency_key':'same-plan-key'}
    a=client.post('/api/journeys',json=body,headers=h);b=client.post('/api/journeys',json=body,headers=h)
    assert a.status_code==201 and b.status_code==201 and a.json()['journey']['id']==b.json()['journey']['id']
    jid=a.json()['journey']['id']
    for _ in range(2):assert client.post('/api/journeys/'+jid+'/book',json={'authorized':True},headers=h).status_code==200
    assert len(client.get('/api/state',headers=h).json()['bookings'])==3


def test_safety_notification_requires_consent(client):
    h=auth(client)
    assert client.post('/api/safety/contacts',json={'name':'Test','phone':'+255700000001','consent':False},headers=h).status_code==422
    c=client.post('/api/safety/contacts',json={'name':'Test','phone':'+255700000001','consent':True},headers=h).json()
    r=client.post('/api/safety/incidents',json={'message':'Please call me','authorized':True,'contact_ids':[c['id']]},headers=h)
    assert r.status_code==200 and not r.json()['emergency_services_dispatched'] and r.json()['mode']=='local'


def test_migrations_idempotent(tmp_path):
    from app.db import make_engine
    e=make_engine('sqlite:///'+(tmp_path/'migrate.db').as_posix())
    migrate(e);migrate(e)
    from sqlalchemy import inspect
    assert 'booking_requests' in inspect(e).get_table_names()
    assert 'schema_versions' in inspect(e).get_table_names()


def test_at_adapter_real_http_contract_and_no_credentials_leak(monkeypatch):
    import app.integrations as integration
    captured={}
    class FakeResponse:
        def raise_for_status(self):pass
        def json(self):return {'SMSMessageData':{'Recipients':[{'statusCode':101,'messageId':'at-test'}]}}
    class FakeClient:
        def __init__(self,**kwargs):pass
        def __enter__(self):return self
        def __exit__(self,*args):pass
        def post(self,url,**kwargs):captured.update(url=url,**kwargs);return FakeResponse()
    monkeypatch.setattr(settings,'at_mode','sandbox');monkeypatch.setattr(settings,'at_username','sandbox');monkeypatch.setattr(settings,'at_api_key','test-only-key');monkeypatch.setattr(settings,'at_allowed_recipients','+255700000001')
    monkeypatch.setattr(integration.httpx,'Client',FakeClient)
    r=integration.sms.send('+255700000001','Hello',authorized=True)
    assert r.status=='SUBMITTED' and r.external_id=='at-test'
    assert captured['url']=='https://api.sandbox.africastalking.com/version1/messaging'
    assert captured['data']['username']=='sandbox' and captured['headers']['apiKey']=='test-only-key'
    assert integration.sms.send('+255700000002','Hello',authorized=True).status=='BLOCKED'
    assert integration.sms.send('+255700000001','Hello',authorized=False).status=='BLOCKED'


def test_matching_filters_language_diet_and_accessibility(client):
    h,oh,j=planned(client)
    from app.domain import eligible,TZ
    from datetime import datetime,date,timedelta
    prefs=parse_preferences(REQUEST)
    begin=datetime.combine(date.fromisoformat(prefs.date),datetime.min.time(),tzinfo=TZ)+timedelta(hours=12)
    with SessionLocal() as db:
        culture=list(db.scalars(select(Provider).where(Provider.category=='culture',Provider.destination=='Zanzibar')))
        for p in culture:p.languages=['sw']
        db.flush()
        assert eligible(db,culture[0].organization_id,prefs,'culture',begin,10000)==[]
        culture[0].languages=['en','sw'];culture[0].accessible=False
        prefs.accessible=True;db.flush()
        assert eligible(db,culture[0].organization_id,prefs,'culture',begin,10000)==[]
        prefs.accessible=False;prefs.dietary=['kosher']
        assert eligible(db,culture[0].organization_id,prefs,'food',begin,10000)==[]


def test_recovery_scores_preserve_feasibility_and_rank_cost(client):
    h,oh,j,bs,b,rec=canceled(client)
    scores=[o['score'] for o in rec['options']]
    assert scores==sorted(scores,reverse=True)
    assert all(o['cost_minor']<=rec['remaining_budget_minor'] for o in rec['options'])
    assert all(len(o['downstream_changes'])==2 for o in rec['options'])
    assert all(o['delay_minutes']==0 for o in rec['options'])
    assert rec['options'][0]['provider_name']=='Jirani Cultural Guides'


def test_capacity_rejects_overlapping_confirmations(client):
    from datetime import datetime
    h,oh,j,bs=requested(client);b=bs[0]
    with SessionLocal() as db:
        stored=db.get(Booking,b['id']);stored.status='CONFIRMED';stored.group_size=6;db.flush()
        p=db.get(Provider,b['provider_id'])
        assert not provider_available(db,p,datetime.fromisoformat(b['start_time']),datetime.fromisoformat(b['end_time']),1)
        assert provider_available(db,p,datetime.fromisoformat(b['start_time']),datetime.fromisoformat(b['end_time']),6,stored.id)


def test_provider_matching_reliability_and_community_contribution():
    prefs=parse_preferences(REQUEST)
    regular=Provider(reliability=90,languages=['en'],community_owned=False,category='culture')
    reliable=Provider(reliability=95,languages=['en'],community_owned=False,category='culture')
    community=Provider(reliability=90,languages=['en'],community_owned=True,category='culture')
    s=Service(prices={'USD':3000})
    assert matching_score(reliable,s,prefs)>matching_score(regular,s,prefs)
    assert matching_score(community,s,prefs)>matching_score(regular,s,prefs)

def test_ambiguous_inbound_sms_requests_clarification(client):
    h,oh,j,bs=requested(client);b=bs[0]
    r=client.post('/api/demo/sms',json={'provider_id':b['provider_id'],'text':'Sure, but thirty minutes later','event_id':'unclear'},headers=oh)
    assert r.status_code==200 and r.json()['status']=='CLARIFICATION_REQUIRED'
    assert not r.json()['booking_changed']
    assert all(x['status']=='PENDING_PROVIDER' for x in r.json()['state']['bookings'])


def test_language_bridge_does_not_authorize_booking_changes(client):
    h,oh,j,bs=requested(client);b=bs[0]
    payload={'journey_id':j['id'],'provider_id':b['provider_id'],'text':'Can we start the tour thirty minutes later?','target_language':'sw','translate':True,'authorized':True,'idempotency_key':'translation-test-message'}
    r=client.post('/api/messages',json=payload,headers=h)
    assert r.status_code==200,r.text
    assert r.json()['message']['translated']=='Je, tunaweza kuanza ziara dakika thelathini baadaye?'
    assert not r.json()['booking_modified'] and r.json()['modification_requires_approval']
    assert client.get('/api/bookings',headers=h).json()[0]['start_time']==b['start_time']
    assert len(client.get('/api/messages',headers=h).json())==1
    assert client.post('/api/messages',json=payload,headers=h).json()['duplicate']

def test_complete_search_finds_low_budget_feasible_combination(client):
    h=auth(client)
    r=client.post('/api/journeys',json={'request':REQUEST.replace('$100','$65')},headers=h)
    assert r.status_code==201,r.text
    j=r.json()['journey']
    assert len(j['activities'])==3 and j['budget']['estimated_minor']<=6500

def test_pending_replacement_reserves_budget(client):
    h,oh,j,bs,b,rec=canceled(client)
    r=client.post('/api/recovery/'+rec['id']+'/approve',json={'approved':True},headers=h)
    assert r.status_code==200,r.text
    budget_result=r.json()['state']['journeys'][0]['budget']
    assert budget_result['pending_replacement_minor']==rec['options'][0]['cost_minor']
    assert budget_result['estimated_minor']==7300 and budget_result['remaining_minor']==2700

def test_ops_cannot_fabricate_web_provider_confirmation(client):
    h,oh,j,bs=requested(client)
    r=client.post('/api/bookings/'+bs[0]['id']+'/respond',json={'action':'accept'},headers=oh)
    assert r.status_code==403

def test_post_availability_alias_uses_same_authorization(client):
    h,oh,j,bs=requested(client)
    p=bs[0]['provider_id']
    r=client.post('/api/providers/'+p+'/availability',json={'available':False},headers=oh)
    assert r.status_code==200
    assert client.post('/api/providers/'+p+'/availability',json={'available':True},headers=h).status_code==403

def test_queue_sms_authorization_is_enforced_before_any_record(client):
    from app.domain import queue_sms
    from fastapi import HTTPException
    h,oh,j=planned(client)
    with SessionLocal() as db:
        journey=db.get(Journey,j['id'])
        provider=db.get(Provider,j['activities'][0]['provider_id'])
        before=len(list(db.scalars(select(Communication))))
        with pytest.raises(HTTPException):
            queue_sms(db,journey,provider,'Not authorized',authorized=False)
        assert len(list(db.scalars(select(Communication))))==before

def test_hours_phrase_is_not_mistaken_for_group_size():
    prefs=parse_preferences('Zanzibar $100 for 6 hours')
    assert prefs.duration_minutes==360 and prefs.group_size==1


def test_guest_service_requests_are_scoped_and_completion_earns_points(client):
    from app.travel_models import StayReservation
    from datetime import date,timedelta
    h=auth(client);oh=auth(client,'ops');other=additional_traveler()
    stay=client.post('/api/stays',json=stay_body(),headers=h).json()['reservation']
    payload={'reservation_id':stay['id'],'kind':'concierge','message':'Please arrange an accessible arrival.','authorized':True}
    assert client.post('/api/hospitality/requests',json=payload,headers=h).status_code==409
    assert client.post('/api/stays/'+stay['id']+'/respond',json={'action':'accept'},headers=oh).status_code==200
    assert client.post('/api/hospitality/requests',json=payload,headers=other).status_code==403
    r=client.post('/api/hospitality/requests',json=payload,headers=h);assert r.status_code==201,r.text
    request_id=r.json()['request']['id']
    assert client.post('/api/hospitality/requests/'+request_id+'/respond',json={'status':'DONE','response':'Your host will meet you at the entrance.'},headers=h).status_code==403
    assert client.post('/api/hospitality/requests/'+request_id+'/respond',json={'status':'DONE','response':'Your host will meet you at the entrance.'},headers=oh).status_code==200
    assert client.get('/api/hospitality/state',headers=other).json()['requests']==[]
    assert client.get('/api/hospitality/state',headers=h).json()['requests'][0]['status']=='DONE'
    path='/api/hospitality/stays/'+stay['id']+'/complete'
    assert client.post(path,json={'authorized':True},headers=oh).status_code==409
    with SessionLocal() as db:
        saved=db.get(StayReservation,stay['id']);saved.check_in=str(date.today()-timedelta(days=2));saved.check_out=str(date.today());db.commit()
    assert client.post(path,json={'authorized':True},headers=h).status_code==403
    assert client.post(path,json={'authorized':True},headers=oh).status_code==200
    assert client.get('/api/hospitality/state',headers=h).json()['loyalty']['points']==10
    assert client.post('/api/hospitality/requests',json=payload,headers=h).status_code==409


def test_staff_attendance_payroll_and_analytics_are_role_scoped(client):
    from datetime import datetime,timedelta,timezone
    h=auth(client);oh=auth(client,'ops');now=datetime.now(timezone.utc)
    payload={'staff_name':'Test guide','job':'Meet arriving guests','starts_at':(now-timedelta(minutes=30)).isoformat(),'ends_at':(now+timedelta(hours=2)).isoformat(),'pay_minor':2000000,'currency':'TZS'}
    assert client.post('/api/hospitality/shifts',json=payload,headers=h).status_code==403
    r=client.post('/api/hospitality/shifts',json=payload,headers=oh);assert r.status_code==201,r.text
    path='/api/hospitality/shifts/'+r.json()['shift']['id']+'/action'
    assert client.post(path,json={'action':'pay_demo'},headers=oh).status_code==409
    assert client.post(path,json={'action':'complete'},headers=oh).status_code==409
    assert client.post(path,json={'action':'check_in'},headers=h).status_code==403
    assert client.post(path,json={'action':'check_in'},headers=oh).status_code==200
    assert client.post(path,json={'action':'complete'},headers=oh).status_code==200
    paid=client.post(path,json={'action':'pay_demo'},headers=oh)
    assert paid.status_code==200 and paid.json()['money_moved'] is False and paid.json()['shift']['payroll_status']=='PAID_DEMO'
    own=client.get('/api/hospitality/state',headers=h).json();assert own['shifts']==[] and own['analytics'] is None
    metrics=client.get('/api/hospitality/state',headers=oh).json()['analytics']
    assert metrics['confirmed_room_nights']==0 and metrics['recorded_receipts']=={} and metrics['available_room_nights']==63


def test_referral_signup_is_persisted_without_unearned_rewards(client,password_accounts):
    from app.travel_models import LoyaltyAccount
    a={'email':'referrer@example.test','password':'a-good-password-123','display_name':'Referrer'}
    assert client.post('/api/auth/register',json=a).status_code==201
    code=client.get('/api/hospitality/state').json()['loyalty']['referral_code']
    assert client.post('/api/hospitality/loyalty/consent',json={'marketing_consent':True}).json()['messages_sent'] is False
    friend={**a,'email':'friend@example.test','display_name':'Friend','referral_code':code}
    assert client.post('/api/auth/register',json={**friend,'referral_code':'SF-0000000000'}).status_code==422
    r=client.post('/api/auth/register',json=friend);assert r.status_code==201,r.text
    friend_id=r.json()['user']['id']
    with SessionLocal() as db:
        account=db.scalar(select(LoyaltyAccount).where(LoyaltyAccount.traveler_id==friend_id));assert account.referred_by
    loyalty=client.get('/api/hospitality/state').json()['loyalty']
    assert loyalty['points']==0 and loyalty['completed_referrals']==0 and not loyalty['marketing_consent']


def test_trip_tracking_requires_separate_consent_and_only_operations_can_watch(client):
    import jwt
    from datetime import datetime,timedelta,timezone
    h=auth(client);oh=auth(client,'ops');provider=auth(client,'provider');other=additional_traveler()
    legacy=fresh_fix(client,h)
    assert client.post('/api/safety/location',json=legacy,headers=h).status_code==200
    assert client.get('/api/safety/tracking',headers=oh).json()['travelers']==[]
    lease=client.post('/api/safety/location/start',json={'authorized':True,'share_with_operations':True},headers=h).json()['sharing_id']
    fix={**legacy,'sharing_id':lease}
    assert client.post('/api/safety/location',json=legacy,headers=h).status_code==409
    assert client.post('/api/safety/location',json=fix,headers=h).status_code==200
    data=client.get('/api/safety/tracking',headers=oh).json()
    assert len(data['travelers'])==1 and data['refresh_seconds']==5
    shared=data['travelers'][0]
    assert shared['location']['lat']==fix['lat'] and 'consent_key' not in shared['location']
    assert set(shared['location'])=={'lat','lng','accuracy_m','captured_at','expires_at'}
    for headers in [h,other,provider]:assert client.get('/api/safety/tracking',headers=headers).status_code==403
    with SessionLocal() as db:
        org=Organization(name='Separate organization');db.add(org);db.flush()
        operator=User(organization_id=org.id,role='ops',display_name='Separate operator');db.add(operator);db.commit()
        token=jwt.encode({'sub':operator.id,'exp':datetime.now(timezone.utc)+timedelta(hours=1),'iss':'safari-os-demo','aud':'safari-os'},settings.auth_secret,algorithm='HS256')
    assert client.get('/api/safety/tracking',headers={'Authorization':'Bearer '+token}).json()['travelers']==[]
    assert client.post('/api/safety/location/stop',json={'authorized':True},headers=h).status_code==200
    assert client.get('/api/safety/tracking',headers=oh).json()['travelers']==[]


def test_live_tracking_positions_advance_and_expired_fixes_are_hidden(client):
    from datetime import datetime,timedelta,timezone
    from app.travel_models import LiveLocation
    h=auth(client);oh=auth(client,'ops')
    fix=fresh_fix(client,h)
    lease=client.post('/api/safety/location/start',json={'authorized':True,'share_with_operations':True},headers=h).json()['sharing_id']
    fix={**fix,'sharing_id':lease,'captured_at':(datetime.now(timezone.utc)-timedelta(seconds=10)).isoformat()}
    assert client.post('/api/safety/location',json=fix,headers=h).status_code==200
    newer={**fix,'lat':-6.163,'captured_at':datetime.now(timezone.utc).isoformat()}
    assert client.post('/api/safety/location',json=newer,headers=h).status_code==200
    assert client.post('/api/safety/location',json=fix,headers=h).json()['location']['lat']==newer['lat']
    assert client.get('/api/safety/tracking',headers=oh).json()['travelers'][0]['location']['lat']==newer['lat']
    with SessionLocal() as db:
        point=db.scalar(select(LiveLocation));point.expires_at=(datetime.now(timezone.utc)-timedelta(seconds=1)).isoformat();db.commit()
    assert client.get('/api/safety/tracking',headers=oh).json()['travelers']==[]


def test_tracking_migration_preserves_legacy_locations_without_expanding_consent(tmp_path):
    from sqlalchemy import text,inspect
    from app.db import make_engine
    e=make_engine('sqlite:///'+(tmp_path/'legacy-tracking.db').as_posix())
    with e.begin() as connection:
        connection.execute(text('CREATE TABLE schema_versions (version INTEGER PRIMARY KEY, applied_at VARCHAR(40) NOT NULL)'))
        for version in [1,4,5]:connection.execute(text("INSERT INTO schema_versions VALUES (:version,'2026-12-04')"),{'version':version})
        connection.execute(text('CREATE TABLE traveler_location_shares (id VARCHAR(36) PRIMARY KEY, lat FLOAT)'))
        connection.execute(text("INSERT INTO traveler_location_shares VALUES ('legacy',-6.162)"))
    migrate(e);migrate(e)
    with e.connect() as connection:
        row=connection.execute(text('SELECT lat,trip_tracking FROM traveler_location_shares')).one()
        assert row[0]==-6.162 and not row[1]
        assert 'trip_tracking' in {c['name'] for c in inspect(connection).get_columns('traveler_location_shares')}
    e.dispose()
