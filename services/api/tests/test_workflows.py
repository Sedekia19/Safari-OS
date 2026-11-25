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


def test_ussd_acceptance_and_session_identity(client):
    h,oh,j,bs=requested(client);b=bs[0]
    payload={'provider_id':b['provider_id'],'session_id':'ussd-test','text':''}
    assert client.post('/api/demo/ussd',json=payload,headers=oh).json()['response'].startswith('CON')
    for value in ['1','1*1','1*1*1']:
        payload['text']=value;r=client.post('/api/demo/ussd',json=payload,headers=oh);assert r.status_code==200,r.text
    assert r.json()['response'].startswith('END CONFIRMED')
    assert client.post('/api/demo/ussd',json=payload,headers=oh).json()['response'].startswith('END CONFIRMED')
    payload['provider_id']=next(b2['provider_id'] for b2 in bs if b2['provider_id']!=b['provider_id'])
    assert client.post('/api/demo/ussd',json=payload,headers=oh).status_code==403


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
