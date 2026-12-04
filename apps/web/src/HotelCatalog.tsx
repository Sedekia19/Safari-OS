import{BedDouble,MapPin}from"lucide-react";
import{Button}from"./components";
import{useLocale}from"./Locale";
import{money}from"./lib";
import type{Hotel}from"./hotelInventory";
import photos from"../public/hotel-photos.json";
import{ListingPhotoCredit,type ListingPhoto}from"./listingPhotos";
const keys:Record<string,string>={Zanzibar:"hotel-zanzibar",Moshi:"hotel-moshi",Arusha:"hotel-arusha","Dar es Salaam":"hotel-dar"};
export const hotelPhoto=(destination:string):ListingPhoto=>photos.find(photo=>photo.key===keys[destination])??photos[0];
export default function HotelCatalog({hotels,currency,availability,availabilityReady,onSelect}:{hotels:Hotel[];currency:string;availability:Record<string,boolean>;availabilityReady:boolean;onSelect:(id:string)=>void;}){
  const{t}=useLocale();
  return<div className="hotel-grid">{hotels.map(hotel=>{
    const available=hotel.rooms.filter(room=>availability[room.id]);
    const rates=(available.length?available:hotel.rooms).map(room=>room.prices[currency]).filter(Number.isFinite);
    const photo=hotelPhoto(hotel.destination);
    return<article className="hotel-card"key={hotel.id}><div className="hotel-visual"><img src={photo.src}alt={photo.alt}loading="lazy"width="700"height="440"/><span>{t("Sample property photo","Picha ya mfano wa malazi")}</span></div><div className="hotel-body"><div className="service-tags"><span>{hotel.is_demo?t("Demonstration property","Malazi ya mfano"):t("Accommodation","Malazi")}</span>{hotel.shareable&&<span>{t("Shared apartments offered","Nyumba za kushiriki")}</span>}</div><h2>{hotel.name}</h2><p><MapPin size={15}/>{hotel.destination}</p><ListingPhotoCredit photo={photo}/><p><BedDouble size={16}/>{hotel.rooms.length} {t("matching room options","chaguo za vyumba zinazolingana")}</p><div className="room-amenities">{hotel.amenities.slice(0,4).map(amenity=><span key={amenity}>{amenity}</span>)}</div><div className="room-price">{rates.length>0&&<><span>{t("Rooms from","Vyumba kuanzia")}</span><strong>{money(Math.min(...rates),currency)}</strong><span>{t("per room / night","kwa chumba / usiku")}</span></>}</div><p className="hotel-availability"role="status">{availabilityReady?`${available.length} ${t("room option(s) available for your dates","chaguo za vyumba zinazopatikana kwa tarehe zako")}`:t("Checking room availability…","Inakagua nafasi za vyumba…")}</p><Button onClick={()=>onSelect(hotel.id)}>{t("View rooms at this hotel","Ona vyumba vya hoteli hii")}</Button><p className="fine">{t("Property photos illustrate a style; they are not verified photos of the demonstration accommodation.","Picha ni mifano ya mtindo; si picha zilizothibitishwa za malazi ya mfano.")}</p></div></article>;
  })}</div>;
}
