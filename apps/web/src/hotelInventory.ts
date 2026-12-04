import type{Room}from"./travel";
export interface Hotel {id:string;name:string;destination:string;rooms:Room[];amenities:string[];shareable:boolean;accessible:boolean;is_demo:boolean;}
/** Stable provider ownership, rather than matching display names, determines a hotel's rooms. */
export function hotelsForRooms(rooms:Room[]):Hotel[]{
  const hotels=new Map<string,Hotel>();
  for(const room of rooms){
    if(room.active===false)continue;
    let hotel=hotels.get(room.provider_id);
    if(!hotel){hotel={id:room.provider_id,name:room.provider_name,destination:room.destination,rooms:[],amenities:[],shareable:false,accessible:false,is_demo:false};hotels.set(hotel.id,hotel);}
    hotel.rooms.push(room);hotel.amenities=Array.from(new Set([...hotel.amenities,...room.amenities]));hotel.shareable||=room.share_allowed;hotel.accessible||=room.accessible;hotel.is_demo||=room.is_demo;
  }
  return [...hotels.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export function roomsAtHotel(rooms:Room[],hotelId:string):Room[]{return rooms.filter(room=>room.provider_id===hotelId&&room.active!==false);}
