"""Role-scoped read models. Provider snapshots omit traveler requests and budgets."""
from datetime import datetime
from sqlalchemy import select
from .models import *
from .domain import rows,activity_list,budget
from .config import settings
from .db import now


def base_dict(row):
    return {c.name:getattr(row,c.name) for c in row.__table__.columns}


def provider_dict(db,p,private=False):
    d=base_dict(p); d['lat']=float(p.lat);d['lng']=float(p.lng)
    if not private: d.pop('phone',None)
    services=rows(db,Service,provider_id=p.id)
    d['services']=[base_dict(s) for s in services]
    d['availability']=[base_dict(a) for a in rows(db,Availability,provider_id=p.id)]
    if services:
        d.update(price_minor=services[0].prices.get('USD'),currency='USD',duration_minutes=services[0].duration_minutes,title=services[0].title)
    return d


def journey_dict(db,j,provider_id=None):
    d=base_dict(j)
    acts=activity_list(db,j.id)
    all_bookings=rows(db,Booking,journey_id=j.id)
    if provider_id:
        acts=[a for a in acts if a.provider_id==provider_id or any(b.activity_id==a.id and b.provider_id==provider_id for b in all_bookings)]
        for key in ['request','traveler_id','budget_minor','preferences']:
            d.pop(key,None)
    else:
        d['budget']=budget(db,j)
    d['activities']=[]
    for a in acts:
        ad=base_dict(a);p=db.get(Provider,a.provider_id)
        ad.update(lat=float(p.lat),lng=float(p.lng),provider_name=p.name,is_demo=p.is_demo,currency=j.currency,duration_minutes=int((datetime.fromisoformat(a.end_time)-datetime.fromisoformat(a.start_time)).total_seconds()/60))
        ad['dependencies']=[x.depends_on_id for x in rows(db,Dependency,activity_id=a.id)]
        bookings=[b for b in all_bookings if b.activity_id==a.id and (not provider_id or b.provider_id==provider_id)]
        bookings.sort(key=lambda x:x.created_at,reverse=True)
        current=bookings[0] if bookings else None
        ad['booking_id']=current.id if current else None;ad['booking_reference']=current.reference if current else None
        d['activities'].append(ad)
    return d


def recovery_dict(db,r):
    d=base_dict(r)
    d['options']=[{'id':o.id,'score':o.score,**o.detail} for o in sorted(rows(db,RecoveryOption,recovery_id=r.id),key=lambda x:-x.score)]
    app=next(iter(rows(db,Approval,recovery_id=r.id)),None)
    d['approval_status']=app.status if app else None
    j=db.get(Journey,r.journey_id);d['remaining_budget_minor']=budget(db,j)['remaining_minor'];d['currency']=j.currency
    return d


def impact_summary(db,journey_ids):
    impacts=list(db.scalars(select(Impact).where(Impact.journey_id.in_(journey_ids)))) if journey_ids else []
    totals={};local={};community={}
    net_records=[]
    for i in impacts:
        refunded=sum(r.amount_minor for r in rows(db,Refund,payment_id=i.payment_id) if r.status=='CONFIRMED')
        amount=max(0,i.amount_minor-refunded)
        if not amount:continue
        net_records.append({**base_dict(i),'amount_minor':amount})
        totals[i.currency]=totals.get(i.currency,0)+amount
        p=db.get(Provider,i.provider_id)
        if p.category in {'culture','food'}: local[i.currency]=local.get(i.currency,0)+amount
        if p.community_owned: community[i.currency]=community.get(i.currency,0)+amount
    return {'businesses_supported':len({i['provider_id'] for i in net_records}),'recorded_spending':totals,'local_guide_and_food_spending':local,'community_owned_spending':community,'records':net_records,'is_demo':all(i.is_demo for i in impacts),'explanation':'Recorded ledger transactions minus confirmed refunds. Demo records are fictional spending; no conservation, carbon or employment outcomes are inferred.'}


def snapshot(db,user):
    providers=list(db.scalars(select(Provider).where(Provider.organization_id==user.organization_id).order_by(Provider.id)))
    js=list(db.scalars(select(Journey).where(Journey.organization_id==user.organization_id).order_by(Journey.created_at.desc())))
    if user.role=='traveler': js=[j for j in js if j.traveler_id==user.id]
    all_b=list(db.scalars(select(Booking).join(Journey).where(Journey.organization_id==user.organization_id)))
    if user.role=='provider':
        all_b=[b for b in all_b if b.provider_id==user.provider_id]
        ids={b.journey_id for b in all_b};js=[j for j in js if j.id in ids]
    ids=[j.id for j in js]
    all_b=[b for b in all_b if b.journey_id in ids]
    rec=list(db.scalars(select(Recovery).where(Recovery.journey_id.in_(ids)).order_by(Recovery.created_at.desc()))) if ids and user.role!='provider' else []
    events=list(db.scalars(select(Event).where(Event.organization_id==user.organization_id).order_by(Event.created_at.desc()).limit(200)))
    if user.role=='traveler': events=[e for e in events if e.journey_id in ids or e.journey_id is None]
    if user.role=='provider': events=[e for e in events if e.actor in {user.id,'sms:'+str(user.provider_id)}]
    comm=list(db.scalars(select(Communication).where(Communication.organization_id==user.organization_id).order_by(Communication.created_at.desc()).limit(300)))
    comm=[c for c in comm if (c.provider_id==user.provider_id if user.role=='provider' else c.journey_id in ids)]
    recovered=[r for r in rec if r.status=='RECOVERED']
    times=[(datetime.fromisoformat(r.recovered_at)-datetime.fromisoformat(r.created_at)).total_seconds() for r in recovered if r.recovered_at]
    response_times=[(datetime.fromisoformat(b.updated_at)-datetime.fromisoformat(b.created_at)).total_seconds() for b in all_b if b.status=='CONFIRMED']
    imp=impact_summary(db,ids) if user.role!='provider' else {'businesses_supported':0,'recorded_spending':{},'records':[],'is_demo':True}
    payments=list(db.scalars(select(Payment).where(Payment.journey_id.in_(ids)))) if ids else []
    if user.role=='provider': payments=[p for p in payments if any(b.id==p.booking_id for b in all_b)]
    return {
      'is_demo':settings.demo_mode,'synced_at':now(),
      'user':{'id':user.id,'role':user.role,'display_name':user.display_name,'provider_id':user.provider_id},
      'journeys':[journey_dict(db,j,user.provider_id if user.role=='provider' else None) for j in js],
      'providers':[provider_dict(db,p,user.role in {'ops','superadmin'} or p.id==user.provider_id) for p in providers],
      'bookings':[{**base_dict(b),'provider_name':db.get(Provider,b.provider_id).name,'title':db.get(Activity,b.activity_id).title} for b in sorted(all_b,key=lambda x:x.created_at,reverse=True)],
      'recoveries':[recovery_dict(db,r) for r in rec],
      'events':[base_dict(e) for e in events],
      'communications':[{k:v for k,v in base_dict(c).items() if k!='recipient' or user.role in {'ops','superadmin','provider'}} for c in comm],
      'payments':[base_dict(p) for p in payments],
      'refunds':[base_dict(r) for p in payments for r in rows(db,Refund,payment_id=p.id)],
      'impact':imp,
      'metrics':{'active_journeys':sum(j.status not in {'COMPLETED','CANCELED'} for j in js),'pending_bookings':sum(b.status=='PENDING_PROVIDER' for b in all_b),'confirmed_bookings':sum(b.status=='CONFIRMED' for b in all_b),'active_disruptions':sum(r.status!='RECOVERED' for r in rec),'recovered_journeys':len({r.journey_id for r in recovered}),'average_recovery_seconds':round(sum(times)/len(times),1) if times else None,'provider_response_seconds':round(sum(response_times)/len(response_times),1) if response_times else None,'recorded_revenue':imp.get('recorded_spending',{}),'provider_count':len(providers)},
      'integrations':{'sms':{'mode':settings.at_mode,'configured':bool(settings.at_api_key and settings.at_username),'status':'Local demo only · no network messages' if settings.at_mode=='local' else 'Configured' if settings.at_api_key and settings.at_username else 'Credentials required'},'ai':{'mode':'llm' if settings.llm_api_key and settings.llm_model else 'rules','configured':bool(settings.llm_api_key and settings.llm_model)},'payments':{'mode':'demo','configured':False},'maps':{'mode':'straight-line','routing_configured':False},'database':{'dialect':db.bind.dialect.name}},
    }
