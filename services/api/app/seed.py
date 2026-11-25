"""Fictional Tanzania demonstration network; never represents real businesses."""
from datetime import date, timedelta
from sqlalchemy import select
from .db import Base, SessionLocal, engine
from .models import Organization, User, TravelerProfile, Destination, Provider, Service, Availability, Event

DEMO_ORG = '10000000-0000-4000-8000-000000000001'
DEMO_TRAVELER = '10000000-0000-4000-8000-000000000002'
DEMO_OPS = '10000000-0000-4000-8000-000000000003'

# Price pairs are independent fictional USD/TZS quotes, not exchange conversions.
DATA = [
 ('Zanzibar', 'Mji Stories Collective', 'culture', 'Stone Town living heritage walk', -6.1623,39.1902,120,3500,8500000,96,True),
 ('Zanzibar', 'Jirani Cultural Guides', 'culture', 'Hidden courtyards & Swahili stories', -6.1631,39.1928,90,2800,7000000,93,True),
 ('Zanzibar', 'Karibu Heritage Studio', 'culture', 'Swahili craft & storytelling workshop', -6.1615,39.1931,100,3000,7500000,89,True),
 ('Zanzibar', 'Bahari Community Kitchen', 'food', 'A taste of the islands', -6.1620,39.1890,60,2000,5000000,95,True),
 ('Zanzibar', 'Mama Pwani Table', 'food', 'Swahili seafood & seasonal lunch', -6.1640,39.1910,60,1800,4500000,91,True),
 ('Zanzibar', 'Golden Hour Dhow Collective', 'sunset', 'Stone Town golden-hour dhow', -6.1580,39.1870,60,2500,6000000,94,True),
 ('Zanzibar', 'Forodhani Evening Walks', 'sunset', 'Waterfront sunset & evening stories', -6.1600,39.1880,45,1500,3800000,90,True),
 ('Zanzibar', 'Viungo Spice Homestead', 'spice', 'Spice garden & family lunch', -6.0910,39.2500,120,4000,10000000,90,True),
 ('Zanzibar', 'Mtaa Artisan Circle', 'artisan', 'Meet the makers of Stone Town', -6.1630,39.1920,60,1800,4500000,92,True),
 ('Zanzibar', 'Jua House', 'hotel', 'Old town courtyard stay', -6.1650,39.1940,60,5000,12500000,93,False),
 ('Zanzibar', 'Kisiwa Shared Transfers', 'transport', 'Old town private transfer', -6.1660,39.1950,30,1200,3000000,94,True),
 ('Dar es Salaam', 'Mji Arts Co-op', 'culture', 'City arts & heritage walk', -6.8150,39.2860,120,3000,7500000,95,True),
 ('Dar es Salaam', 'Kariakoo Local Table', 'food', 'Coastal market tasting', -6.8180,39.2780,60,1600,4000000,92,True),
 ('Dar es Salaam', 'Msasani Evening Collective', 'sunset', 'Msasani waterfront sunset', -6.7620,39.2730,60,2000,5000000,92,True),
 ('Arusha', 'Meru Culture Circle', 'culture', 'Coffee & village heritage', -3.3720,36.6940,120,3000,7500000,94,True),
 ('Arusha', 'Kijiji Kitchen', 'food', 'Community farm lunch', -3.3710,36.6930,60,1500,3800000,92,True),
 ('Arusha', 'Meru Sunset Guides', 'sunset', 'Golden-hour garden walk', -3.3700,36.6950,60,2000,5000000,91,True),
 ('Moshi', 'Kili Neighbourhood Guides', 'culture', 'Chagga culture & coffee stories', -3.3400,37.3400,120,3000,7500000,93,True),
 ('Moshi', 'Chagga Home Table', 'food', 'Traditional family lunch', -3.3410,37.3410,60,1600,4000000,92,True),
 ('Moshi', 'Kili Evening Collective', 'sunset', 'Foothill sunset walk', -3.3390,37.3420,60,1800,4500000,91,True),
 ('Moshi', 'Rafiki Homestay', 'homestay', 'Family courtyard stay', -3.3420,37.3430,60,3500,8500000,90,True),
]


def seed(db):
    if db.get(Organization, DEMO_ORG):
        return
    db.add(Organization(id=DEMO_ORG,name='SAFARI OS demonstration',is_demo=True)); db.flush()
    db.add_all([User(id=DEMO_TRAVELER,organization_id=DEMO_ORG,role='traveler',display_name='Alex · demo traveler'),User(id=DEMO_OPS,organization_id=DEMO_ORG,role='ops',display_name='Demo operations')]); db.flush()
    db.add(TravelerProfile(user_id=DEMO_TRAVELER,language='en'))
    for name,lat,lng in [('Zanzibar',-6.1622,39.1921),('Dar es Salaam',-6.7924,39.2083),('Arusha',-3.3869,36.6830),('Moshi',-3.3430,37.3507)]:
        db.add(Destination(name=name,lat=str(lat),lng=str(lng)))
    for i,(dest,name,category,title,lat,lng,duration,usd,tzs,reliability,community) in enumerate(DATA,1):
        pid=f'20000000-0000-4000-8000-{i:012d}'
        db.add(Provider(id=pid,organization_id=DEMO_ORG,name=name,destination=dest,phone=f'+25570000{i:04d}',category=category,description=f'Fictional demo provider. {title}. Coordinates indicate an approximate demonstration location, not a real business.',lat=str(lat),lng=str(lng),languages=['en','sw'],dietary=['vegetarian','seafood','halal'] if category=='food' else [],accessible=category not in ['sunset','spice'],community_owned=community,verified=False,is_demo=True,available=True,capacity=6,reliability=reliability)); db.flush()
        db.add(Service(provider_id=pid,title=title,duration_minutes=duration,prices={'USD':usd,'TZS':tzs},cancellation_fee_minor=0))
        db.add(Availability(provider_id=pid,date_from=date.today().isoformat(),date_to=(date.today()+timedelta(days=90)).isoformat(),start_minute=990 if category=='sunset' else 480,end_minute=1140,capacity=6))
        db.add(User(id=f'30000000-0000-4000-8000-{i:012d}',organization_id=DEMO_ORG,role='provider',display_name=name,provider_id=pid))
    db.add(Event(organization_id=DEMO_ORG,journey_id=None,kind='system',title='Demo provider network ready',detail=f'{len(DATA)} fictional providers seeded. Availability, quotes and transfer estimates are demonstration data.',actor='seed'))
    db.commit()


if __name__ == '__main__':
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        seed(session)
    print('SAFARI OS demo database ready (fictional providers).')

