import{useState}from"react";
import{MapPin,Minus,Plus}from"lucide-react";
import{isFreshLocation,type SharedLocation}from"./locationTracking";
import{useLocale}from"./Locale";

/** The pin always uses a received device fix, never the itinerary's planned coordinates. */
export default function LiveLocationMap({point,label}:{point:SharedLocation;label:string}){
  const{t}=useLocale();const[zoom,setZoom]=useState(15),[tileError,setTileError]=useState(false);
  if(!isFreshLocation(point))return<div className="live-map-empty"><MapPin/><strong>{t("Your live map is private and optional.","Ramani yako ya sasa ni ya faragha na hiari.")}</strong><p>{t("Turn tracking on and allow location access to see your current position. A missing or expired GPS fix is never shown as live.","Washa ufuatiliaji na ruhusu eneo ili kuona mahali ulipo. Eneo lisilopatikana au lililoisha halionyeshwi kama la sasa.")}</p></div>;
  const lat=point.lat!,lng=point.lng!,latitude=Math.max(-85.0511,Math.min(85.0511,lat));
  const sin=Math.sin(latitude*Math.PI/180),scale=256*2**zoom;
  const centerX=(lng+180)/360*scale,centerY=(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*scale;
  const tiles=[];const count=2**zoom;
  for(let y=Math.floor((centerY-180)/256);y<=Math.floor((centerY+180)/256);y++)for(let x=Math.floor((centerX-320)/256);x<=Math.floor((centerX+320)/256);x++)if(y>=0&&y<count)tiles.push({key:`${zoom}-${x}-${y}`,src:`https://tile.openstreetmap.org/${zoom}/${((x%count)+count)%count}/${y}.png`,x:x*256-centerX+320,y:y*256-centerY+180});
  const metersPerPixel=156543.03392*Math.cos(latitude*Math.PI/180)/2**zoom;
  const radius=Math.min(220,Math.max(10,(point.accuracy_m??0)/metersPerPixel));
  return<div className="live-map"role="group"aria-label={t("Live GPS position map","Ramani ya eneo la GPS")}>
    <svg viewBox="0 0 640 360"role="img"aria-label={`${label}: ${lat.toFixed(5)}, ${lng.toFixed(5)}`}><rect width="640"height="360"fill="#dbe8df"/>{tiles.map(tile=><image key={tile.key}href={tile.src}x={tile.x}y={tile.y}width="256"height="256"onError={()=>setTileError(true)}/>)}<circle cx="320"cy="180"r={radius}fill="#237bce24"stroke="#267ed5"strokeWidth="1.5"/><circle cx="320"cy="180"r="10"fill="#1471c1"stroke="white"strokeWidth="4"/></svg>
    <div className="live-map-label">{label}</div><div className="live-map-controls"><button type="button"aria-label={t("Zoom in","Kuza ramani")}disabled={zoom===18}onClick={()=>setZoom(value=>Math.min(18,value+1))}><Plus size={18}/></button><button type="button"aria-label={t("Zoom out","Punguza ramani")}disabled={zoom===3}onClick={()=>setZoom(value=>Math.max(3,value-1))}><Minus size={18}/></button></div>
    {tileError&&<p className="live-map-error"role="status">{t("Map tiles unavailable. Your GPS coordinates below remain available.","Ramani haipatikani. Viwianishi vya GPS vinapatikana hapa chini.")}</p>}
    <a className="live-map-attribution"href="https://www.openstreetmap.org/copyright"target="_blank"rel="noreferrer">© OpenStreetMap contributors</a>
  </div>;
}
