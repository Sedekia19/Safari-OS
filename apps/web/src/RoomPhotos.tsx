import{useEffect,useRef,useState}from"react";
import{Images,X}from"lucide-react";
import{useLocale}from"./Locale";
export const roomPhotos=[
 {src:"/sample-double-room.jpg",title:"Private double room",alt:"A private room with a double bed and crisp white bedding",author:"Scenehaus Production",source:"https://www.pexels.com/photo/cozy-hotel-room-with-neatly-made-bed-33753444/"},
 {src:"/sample-twin-room.jpg",title:"Twin guest room",alt:"Two separate single beds in a bright guest room with garden windows",author:"Trần Chính",source:"https://www.pexels.com/photo/beds-in-a-hotel-room-20666872/"},
 {src:"/sample-homestay-room.jpg",title:"Cozy homestay bedroom",alt:"A cozy bedroom viewed through a wooden doorway",author:"Erik Mclean",source:"https://www.pexels.com/photo/a-bedroom-from-the-wooden-door-9582668/"},
 {src:"/sample-shared-apartment.jpg",title:"Shared apartment living space",alt:"An apartment living space with sofa, dining table and shared kitchen",author:"Max Vakhtbovych",source:"https://www.pexels.com/photo/contemporary-apartment-with-living-room-and-kitchen-7019013/"},
];
export function sampleRoomPhoto(kind:string){return kind==="apartment"?roomPhotos[3]:kind==="twin"?roomPhotos[1]:kind==="homestay"?roomPhotos[2]:roomPhotos[0];}
export default function RoomPhotos(){
 const{t}=useLocale();const[selected,setSelected]=useState(-1);const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(selected>=0&&!dialog.current?.open)dialog.current?.showModal();else if(selected<0&&dialog.current?.open)dialog.current.close();},[selected]);
 return<section className="room-sample-section"><div className="section-title"><div><span className="eyebrow">{t("TAKE A LOOK INSIDE","ANGALIA NDANI")}</span><h2>{t("See the rooms before you choose.","Ona vyumba kabla ya kuchagua.")}</h2><p>{t("Real interior photographs, shown as sample styles for the demonstration listings.","Picha halisi za ndani, kama mifano ya mitindo ya vyumba vya majaribio.")}</p></div><Images size={26}/></div><div className="room-sample-grid">{roomPhotos.map((photo,index)=><button className="room-sample-card"key={photo.src}onClick={()=>setSelected(index)}aria-label={`View sample: ${photo.title}`}><img src={photo.src}alt={photo.alt}loading="lazy"width="600"height="400"/><span>{photo.title}</span><small>{t("View larger photo","Ona picha kubwa")}</small></button>)}</div><p className="fine">{t("These are sample interiors, not verified photographs of the fictional properties. Property-specific photos must be supplied by each accommodation.","Hizi ni picha za mfano, si picha zilizothibitishwa za malazi ya kubuni. Kila malazi yatatoa picha zake.")}</p><dialog ref={dialog}className="room-photo-dialog"onClose={()=>setSelected(-1)}onClick={event=>{if(event.target===dialog.current)dialog.current.close();}}>{selected>=0&&<><button className="room-photo-close"aria-label={t("Close room photo","Funga picha")}onClick={()=>dialog.current?.close()}><X/></button><img src={roomPhotos[selected].src}alt={roomPhotos[selected].alt}/><div className="room-photo-caption"><h2>{roomPhotos[selected].title}</h2><p>{t("Illustrative sample room photograph","Picha ya mfano wa chumba")}</p><a href={roomPhotos[selected].source}target="_blank"rel="noreferrer">{roomPhotos[selected].author} / Pexels</a> · <a href="https://www.pexels.com/license/"target="_blank"rel="noreferrer">Pexels License</a></div></>}</dialog></section>;
}


export function RoomPhotoPreview({photo,onClose}:{photo:{src:string;alt:string;title:string;author:string;source:string};onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);const{t}=useLocale();
 useEffect(()=>{dialog.current?.showModal();},[]);
 return<dialog ref={dialog}className="room-photo-dialog"aria-label={photo.title}onClose={onClose}onClick={event=>{if(event.target===dialog.current)dialog.current?.close();}}><button className="room-photo-close"aria-label={t("Close room photo","Funga picha")}onClick={()=>dialog.current?.close()}><X/></button><img src={photo.src}alt={photo.alt}/><div className="room-photo-caption"><h2>{photo.title}</h2><p>{t("Sample interior photograph; not a verified photo of this demonstration property.","Picha ya mfano wa ndani; si picha iliyothibitishwa ya malazi haya ya mfano.")}</p><a href={photo.source}target="_blank"rel="noreferrer">{photo.author} / Pexels</a></div></dialog>;
}
