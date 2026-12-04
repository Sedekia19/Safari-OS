import photos from "../public/photo-manifest.json";
import { sampleRoomPhoto } from "./RoomPhotos";

export interface ListingPhoto { src:string; alt:string; author:string; source:string; license:string; licenseUrl:string; }
const byKey = Object.fromEntries(photos.map(photo => [photo.key, photo]));
const providerKeys:Record<number,string> = {
  1:"stone-town-walk",2:"courtyard-stories",3:"craft-workshop",4:"island-rice",5:"seafood-lunch",
  6:"golden-dhow",7:"evening-waterfront",8:"spice-garden",9:"artisan-baskets",11:"private-transfer",
  12:"city-art",13:"market-meal",14:"dar-sunset",15:"meru-coffee",16:"farm-lunch",17:"meru-garden",
  18:"chagga-coffee",19:"family-lunch",20:"kili-forest",
};
export function providerPhoto(provider:{id:string;category:string}):ListingPhoto {
  const index=provider.id.startsWith("20000000-0000-4000-8000-")?Number(provider.id.split("-").at(-1)):0;
  const fallback:Record<string,string>={food:"island-rice",culture:"stone-town-walk",sunset:"golden-dhow",artisan:"artisan-baskets",spice:"spice-garden",transport:"private-transfer"};
  return byKey[providerKeys[index]??fallback[provider.category]??"stone-town-walk"];
}
const contentKeys:Record<string,string>={
  "content-demo-02":"zanzibar-culture","content-demo-03":"kitchen-guide","content-demo-05":"lunch-guide",
  "content-demo-06":"moshi-coffee-guide","content-demo-09":"tasting-guide",
  "event-demo-01":"community-table-zanzibar","event-demo-02":"community-table-arusha",
  "event-demo-03":"community-table-moshi","event-demo-04":"community-table-dar",
};
export function editorialPhoto(entry:{id:string;kind:string}):ListingPhoto|null {
  if(contentKeys[entry.id])return byKey[contentKeys[entry.id]];
  if(entry.kind==="food")return byKey["kitchen-guide"];
  if(entry.kind==="event")return byKey["community-table-zanzibar"];
  return null;
}
const roomKeys:Record<string,string>={"room-demo-03":"family-suite","room-demo-05":"foothills-apartment","room-demo-07":"garden-apartment","room-demo-08":"city-double","room-demo-09":"city-apartment"};
export function roomPhoto(room:{id:string;room_type:string}):ListingPhoto {
  if(roomKeys[room.id])return byKey[roomKeys[room.id]];
  return {...sampleRoomPhoto(room.room_type),license:"Pexels License",licenseUrl:"https://www.pexels.com/license/"};
}
export function ListingPhotoCredit({photo}:{photo:ListingPhoto}) {
  return <span className="listing-photo-credit"><a href={photo.source} target="_blank" rel="noreferrer">{photo.author} / Pexels</a></span>;
}
