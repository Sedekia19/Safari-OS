import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, unlink, rmdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import {createHash} from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const directory = dirname(fileURLToPath(import.meta.url));
const temporary = await mkdtemp(join(directory, ".ssr-"));
const bundle = join(temporary, "hospitality.mjs");
after(async () => { await unlink(bundle).catch(() => {}); await rmdir(temporary); });
const compiled = await build({
  stdin: { contents: 'export * from "./Hospitality"; export {LocaleProvider} from "./Locale"; export {default as RoomPhotos} from "./RoomPhotos"; export * from "./listingPhotos"; export {photoCredits} from "./Places"; export {default as LiveLocationMap} from "./LiveLocationMap"; export {default as HotelCatalog} from "./HotelCatalog"; export * from "./hotelInventory";', resolveDir: join(directory, "../src"), loader: "tsx" },
  bundle: true, platform: "node", format: "esm", jsx: "automatic", write: false,
  define: { "import.meta.env": "{}" },
  external: ["react", "react/jsx-runtime", "react-dom", "react-dom/server", "framer-motion", "lucide-react"],
});
await writeFile(bundle, compiled.outputFiles[0].text, "utf8");
const { TravelHome, ExperienceHub, GuidedPlanner, PaymentCenter, LocaleProvider, RoomPhotos, providerPhoto, editorialPhoto, roomPhoto, photoCredits, LiveLocationMap, HotelCatalog, hotelsForRooms, roomsAtHotel } = await import(pathToFileURL(bundle).href);
const provider = { id: "provider", name: "Community guide", category: "culture", destination: "Zanzibar", languages: ["en", "sw"], capacity: 6, accessible: true, available: true, community_owned: true, services: [{ id: "service", title: "Heritage walk", duration_minutes: 90, prices: { TZS: 7000000, USD: 2800 } }] };
const state = { journeys: [], providers: [provider], bookings: [], payments: [], refunds: [], recoveries: [], events: [], metrics: {}, integrations: {} };
const api = { state, busy: false, online: true, action: async () => null, setError: () => {} };
const common = { api, navigate: () => {}, setSelected: () => {} };
const render = (component, props, language = "en") => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => language } });
  try { return renderToStaticMarkup(createElement(LocaleProvider, null, createElement(component, props))); }
  finally { if (oldStorage) Object.defineProperty(globalThis, "localStorage", oldStorage); else delete globalThis.localStorage; }
};

test("discovery exposes explicit booking constraints and total quotes without USSD", () => {
  const html = render(ExperienceHub, common);
  assert.match(html, /Find your next local experience/);
  assert.match(html, /Heritage walk/);
  assert.match(html, /Step-free access required/);
  assert.match(html, /Review booking/);
  assert.doesNotMatch(html, /USSD|guest-menu/);
  assert.match(html, /Travel date/);
});
test("Kiswahili changes the actual booking and planning controls", () => {
  const hub = render(ExperienceHub, common, "sw");
  assert.match(hub, /Tafuta huduma yako ijayo/);
  assert.match(hub, /Kagua ombi/);
  assert.match(hub, /Tarehe ya safari/);
  assert.doesNotMatch(hub, /Your journey keeps moving/);
  const planner = render(GuidedPlanner, common, "sw");
  assert.match(planner, /Bajeti yote/);
  assert.match(planner, /Tafuta ratiba yangu/);
});
test("payment actions require consent and are absent before provider confirmation", () => {
  const booking = { id: "booking", provider_id: "provider", reference: "SF-TEST", start_time: "2026-12-06T12:00:00+03:00", cost_minor: 3000, currency: "USD", status: "PENDING_PROVIDER" };
  const pending = render(PaymentCenter, { api: { ...api, state: { ...state, bookings: [booking] } } });
  assert.doesNotMatch(pending, /Record 30% demo deposit/);
  assert.match(pending, /Payment is available after the provider confirms/);
  const confirmed = render(PaymentCenter, { api: { ...api, state: { ...state, bookings: [{ ...booking, status: "CONFIRMED" }] } } });
  assert.match(confirmed, /disabled=""[^>]*>Record 30% demo deposit/);
  assert.match(confirmed, /No M-Pesa account is connected/);
});
test("a deposit leaves a payable balance while canceled payments offer refund requests", () => {
  const booking = { id: "booking", provider_id: "provider", reference: "SF-TEST", start_time: "2026-12-06T12:00:00+03:00", cost_minor: 3000, currency: "USD", status: "CONFIRMED" };
  const payment = { id: "payment", booking_id: "booking", reference: "DEMO-TEST", amount_minor: 900, currency: "USD", status: "SUCCEEDED_DEMO", mode: "demo" };
  const current = { ...state, bookings: [booking], payments: [payment] };
  const deposit = render(PaymentCenter, { api: { ...api, state: current } });
  assert.match(deposit, /21\.00/);
  assert.doesNotMatch(deposit, /Record 30% demo deposit/);
  assert.match(deposit, /Record remaining demo balance/);
  const canceled = render(PaymentCenter, { api: { ...api, state: { ...current, bookings: [{ ...booking, status: "CANCELED" }] } } });
  assert.match(canceled, /Request demo refund/);
  assert.doesNotMatch(canceled, /Record remaining demo balance/);
});



test("room gallery renders four real, accessible photographs with larger-view controls", () => {
  const html=render(RoomPhotos, {});
  for(const asset of ["double-room","twin-room","homestay-room","shared-apartment"])assert.ok(html.includes(`/sample-${asset}.jpg`));
  assert.equal((html.match(/aria-label="View sample:/g)||[]).length,4);
  assert.match(html, /<dialog/);
  assert.match(html, /not verified photographs of the fictional properties/);
});

test("food cards show food photographs and every seeded listing has its own image", async () => {
  const categories={1:"culture",2:"culture",3:"culture",4:"food",5:"food",6:"sunset",7:"sunset",8:"spice",9:"artisan",11:"transport",12:"culture",13:"food",14:"sunset",15:"culture",16:"food",17:"sunset",18:"culture",19:"food",20:"sunset"};
  const providers=Object.entries(categories).map(([index,category])=>({...provider,id:`20000000-0000-4000-8000-${index.padStart(12,"0")}`,category}));
  const images=providers.map(p=>providerPhoto(p).src);
  const food=providers.filter(p=>p.category==="food");
  const html=render(ExperienceHub,{...common,api:{...api,state:{...state,providers:food}}});
  for(const p of food)assert.ok(html.includes(`src="${providerPhoto(p).src}"`));
  assert.ok(!food.some(p=>/skyline|hero|meru|kilimanjaro/.test(providerPhoto(p).src)));
  const contentDestinations=["Stone Town","Zanzibar","Zanzibar","Arusha","Arusha","Moshi","Moshi","Dar es Salaam","Dar es Salaam"];
  for(let i=1;i<=9;i++)images.push(editorialPhoto({id:`content-demo-${String(i).padStart(2,"0")}`,kind:[3,5,9].includes(i)?"food":"attraction"})?.src??photoCredits[contentDestinations[i-1]].src);
  for(let i=1;i<=4;i++)images.push(editorialPhoto({id:`event-demo-${String(i).padStart(2,"0")}`,kind:"event"}).src);
  for(const[i,room_type]of["double","apartment","suite","homestay","apartment","twin","apartment","double","apartment"].entries())images.push(roomPhoto({id:`room-demo-${String(i+1).padStart(2,"0")}`,room_type}).src);
  assert.equal(images.length,41);
  assert.equal(new Set(images).size,41,"each listing needs a distinct asset");
  const hashes=[];
  for(const src of images){const bytes=await readFile(join(directory,"../public",src));assert.equal(bytes.subarray(0,3).toString("hex"),"ffd8ff",src);assert.ok(bytes.length>10000,src);hashes.push(createHash("sha256").update(bytes).digest("hex"));}
  assert.equal(new Set(hashes).size,41,"renamed copies do not count as unique pictures");
});


test("live map never substitutes destination coordinates for an absent or expired GPS fix",()=>{
  for(const point of [{enabled:false},{enabled:true,lat:-6.162,lng:39.192,expires_at:'2000-01-01T00:00:00Z'}]){
    const html=render(LiveLocationMap,{point,label:'Your current position'});
    assert.match(html,/private and optional/);assert.doesNotMatch(html,/tile.openstreetmap.org|Live GPS position map/);
  }
});

test("a fresh received GPS fix renders an attributed map with accuracy and zoom controls",()=>{
  const point={enabled:true,lat:-6.162,lng:39.192,accuracy_m:12,captured_at:new Date().toISOString(),expires_at:new Date(Date.now()+120000).toISOString()};
  const html=render(LiveLocationMap,{point,label:'Your current position'});
  assert.match(html,/Your current position: -6.16200, 39.19200/);
  assert.match(html,/tile.openstreetmap.org/);assert.match(html,/OpenStreetMap contributors/);
  assert.match(html,/aria-label="Zoom in"/);assert.equal((html.match(/<circle/g)||[]).length,2);
});


test("home keeps destination discovery separate from the experience booking page",()=>{
  const home=render(TravelHome,{navigate:()=>{}});
  assert.match(home,/Your journey keeps moving/);assert.match(home,/Let the destination draw you in/);assert.match(home,/Browse experiences/);
  assert.doesNotMatch(home,/DISCOVER &amp; RESERVE|Search experiences|Travel date|Dietary needs|No matching experiences|Make room for your next adventure/);
  const catalog=render(ExperienceHub,common);
  assert.match(catalog,/DISCOVER &amp; RESERVE/);assert.match(catalog,/Search experiences/);assert.match(catalog,/Heritage walk/);
  assert.doesNotMatch(catalog,/Your journey keeps moving|Let the destination draw you in/);
});


const hotelRoom=(id,provider_id,provider_name,changes={})=>({id,provider_id,provider_name,title:'Room '+id,destination:'Zanzibar',room_type:'double',capacity:2,prices:{TZS:5000000,USD:2000},amenities:['Wi-Fi','Linen'],share_allowed:false,accessible:true,is_demo:true,active:true,...changes});
test("hotels group rooms by owner even when property names match",()=>{
  const inventory=[hotelRoom('a','hotel-1','Same name'),hotelRoom('b','hotel-1','Same name'),hotelRoom('c','hotel-2','Same name'),hotelRoom('hidden','hotel-2','Same name',{active:false})];
  const hotels=hotelsForRooms(inventory);assert.equal(hotels.length,2);assert.deepEqual(hotels.find(h=>h.id==='hotel-1').rooms.map(r=>r.id),['a','b']);assert.deepEqual(roomsAtHotel(inventory,'hotel-2').map(r=>r.id),['c']);assert.deepEqual(roomsAtHotel(inventory,'missing'),[]);
});
test("hotel cards precede room choices and quote available room rates",()=>{
  const inventory=[hotelRoom('budget','hotel-1','Courtyard hotel'),hotelRoom('suite','hotel-1','Courtyard hotel',{title:'Private suite',prices:{TZS:9000000,USD:3600}})];
  const html=render(HotelCatalog,{hotels:hotelsForRooms(inventory),currency:'TZS',availability:{budget:false,suite:true},availabilityReady:true,onSelect:()=>{}});
  assert.match(html,/Courtyard hotel/);assert.match(html,/View rooms at this hotel/);assert.match(html,/1 room option/);assert.match(html,/90,000/);assert.match(html,/hotel-zanzibar.jpg/);assert.doesNotMatch(html,/Private suite|Review &amp; book|Send stay booking request/);
});
test("property photos are four distinct local JPEGs with source credits",async()=>{
  const manifest=JSON.parse(await readFile(join(directory,'../public/hotel-photos.json'),'utf8'));
  const hashes=[];assert.equal(manifest.length,4);
  for(const item of manifest){assert.ok(item.author&&item.source.startsWith('https://www.pexels.com/photo/'));const bytes=await readFile(join(directory,'../public',item.src));assert.equal(bytes.subarray(0,3).toString('hex'),'ffd8ff');assert.ok(bytes.length>10000);hashes.push(createHash('sha256').update(bytes).digest('hex'));}
  assert.equal(new Set(hashes).size,4);
});
