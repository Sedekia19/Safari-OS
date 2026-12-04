"""Idempotent, clearly labeled room/event examples and source-linked editorial content."""
from datetime import datetime,timedelta
from sqlalchemy import select
from .config import settings
from .domain import record,TZ
from .models import Provider,Organization
from .seed import DEMO_ORG
from .travel_models import Room,DestinationContent

def seed_travel(db):
    if not settings.demo_mode or not db.get(Organization,DEMO_ORG):return
    rooms=[
        ('Zanzibar','Jua House','Courtyard double room','double',2,False,True,6500,16000000),
        ('Zanzibar','Jua House','Shared courtyard apartment','apartment',4,True,True,8800,22000000),
        ('Zanzibar','Jua House','Garden family suite','suite',4,False,False,11000,27500000),
        ('Moshi','Rafiki Homestay','Chagga family guest room','homestay',2,False,True,3500,8500000),
        ('Moshi','Rafiki Homestay','Shared foothills apartment','apartment',4,True,True,5600,14000000),
        ('Arusha','Meru Courtyard Lodge','Meru twin room','twin',2,False,True,5200,13000000),
        ('Arusha','Meru Courtyard Lodge','Shared garden apartment','apartment',4,True,True,7200,18000000),
        ('Dar es Salaam','Coastal City Guesthouse','Coastal city double','double',2,False,True,4800,12000000),
        ('Dar es Salaam','Coastal City Guesthouse','Shared city apartment','apartment',3,True,True,6000,15000000),
    ]
    for index,(destination,name,title,kind,capacity,share,accessible,usd,tzs) in enumerate(rooms,1):
        rid=f'room-demo-{index:02d}'
        if db.get(Room,rid):continue
        provider=db.scalar(select(Provider).where(Provider.organization_id==DEMO_ORG,Provider.name==name))
        if not provider:
            provider=record(db,Provider(id=f'21000000-0000-4000-8000-{index:012d}',organization_id=DEMO_ORG,name=name,destination=destination,category='hotel',phone=f'+255799990{index:03d}',description='Fictional demonstration accommodation.',lat='-3.37' if destination=='Arusha' else '-6.81',lng='36.69' if destination=='Arusha' else '39.28',languages=['en','sw'],dietary=[],accessible=accessible,community_owned=True,verified=False,is_demo=True,available=True,capacity=20,reliability=90))
        record(db,Room(id=rid,organization_id=DEMO_ORG,provider_id=provider.id,title=title,destination=destination,
            description='Fictional room inventory for the SAFARI OS demonstration. '+('Opt in to sharing a room with other consenting travelers, with separate reservations and host approval.' if share else 'Reserve the entire room for your party.'),
            room_type=kind,capacity=capacity,prices={'USD':usd,'TZS':tzs},amenities=['Wi-Fi','Linen','Private bathroom' if not share else 'Shared kitchen','Breakfast available'],share_allowed=share,accessible=accessible,active=True,is_demo=True))
    sources={
        'Zanzibar':'https://whc.unesco.org/en/list/173/',
        'Arusha':'https://www.ch.tzembassy.go.tz/tanzania/travel-and-tourism-in-tanzania',
        'Moshi':'https://www.ch.tzembassy.go.tz/tanzania/travel-and-tourism-in-tanzania',
        'Dar es Salaam':'https://www.ch.tzembassy.go.tz/tanzania/travel-and-tourism-in-tanzania',
    }
    content=[
        ('Zanzibar','attraction','Explore Stone Town','Walk through the historic coastal town with a local guide.','Stone Town is a UNESCO World Heritage site with a layered Swahili coastal heritage. Ask your guide about the town’s architecture, public spaces and conservation. Confirm access and opening arrangements directly before visiting.'),
        ('Zanzibar','culture','Culture with care','Ask before taking portraits and follow local guidance.','Choose a community-led walk and ask your host about dress, photography and visiting customs. Cultural experiences should be led with the consent of the people involved.'),
        ('Zanzibar','food','A community kitchen experience','Meet a fictional local host through the bookable experience catalog.','Compare the community food experiences in SAFARI OS. Tell the provider about dietary requirements before booking. Menus and allergy accommodations need confirmation from the provider.'),
        ('Arusha','attraction','Plan your northern Tanzania base','Coordinate a city stay and a locally guided experience.','Use Arusha as a base for a planned northern itinerary. Verify park entry requirements and transfers with the relevant operator; park entry is not included in a room booking.'),
        ('Arusha','food','Community farm lunch','Explore the seeded Kijiji Kitchen experience.','The demonstration catalog includes a community lunch. Review its date, dietary attributes, price and provider confirmation before treating it as booked.'),
        ('Moshi','culture','Coffee and community stories','Choose a community-led cultural experience.','Ask a participating local host about coffee, food and their neighborhood. The bookable providers in this workspace are fictional examples; they are not verified operating businesses.'),
        ('Moshi','attraction','A foothills day from Moshi','Combine your stay with an available local experience.','Check the trip duration and confirmed transport before joining an activity. Climbing permits, mountain guides and emergency evacuation are not included in these demonstration bookings.'),
        ('Dar es Salaam','attraction','Explore with a city guide','Find culture and food experiences in your destination.','Choose a date and a participating city provider. Confirm meeting points and transport with that provider after they accept the booking request.'),
        ('Dar es Salaam','food','Coastal market tasting','A fictional community food experience to try in the demo.','The seeded catalog includes a market tasting. Disclose dietary requirements and review the provider’s response before relying on specific dishes or accommodations.'),
    ]
    for index,(destination,kind,title,summary,detail) in enumerate(content,1):
        cid=f'content-demo-{index:02d}'
        if db.get(DestinationContent,cid):continue
        provider=db.scalar(select(Provider).where(Provider.organization_id==DEMO_ORG,Provider.destination==destination,Provider.category==('food' if kind=='food' else 'culture')).order_by(Provider.id))
        record(db,DestinationContent(id=cid,organization_id=DEMO_ORG,destination=destination,kind=kind,title=title,summary=summary,detail=detail,source_url=sources[destination],provider_id=provider.id if provider else None,is_demo=kind!='attraction'))
    for index,destination in enumerate(sources,1):
        cid=f'event-demo-{index:02d}'
        if db.get(DestinationContent,cid):continue
        provider=db.scalar(select(Provider).where(Provider.organization_id==DEMO_ORG,Provider.destination==destination,Provider.category=='food').order_by(Provider.id))
        start=(datetime.now(TZ)+timedelta(days=7)).replace(hour=13,minute=0,second=0,microsecond=0)
        record(db,DestinationContent(id=cid,organization_id=DEMO_ORG,destination=destination,kind='event',title='Community table · demonstration event',summary='A sample event listing connected to a local food experience.',detail='Fictional demonstration event, not a verified public event. Contact the participating provider to agree the actual date before requesting an experience booking.',source_url=sources[destination],starts_at=start.isoformat(),ends_at=(start+timedelta(hours=2)).isoformat(),provider_id=provider.id if provider else None,is_demo=True))
