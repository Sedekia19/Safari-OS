import{createContext,useContext,useEffect,useRef,useState,type ReactNode}from"react";
import{AlertTriangle,MapPin,X}from"lucide-react";
import{accountAuth}from"./authSession";
import{travelRequest}from"./travel";
import{createLocationTracker,isFreshLocation,type SharedLocation}from"./locationTracking";
export type{SharedLocation}from"./locationTracking";
export interface TravelAdvisory{id:string;destination:string;category:string;severity:string;title:string;detail:string;source_url:string;expires_at:string;created_at:string;is_demo:boolean;}
interface Feed{advisories:TravelAdvisory[];subscription:{enabled:boolean;destinations:string[]};polled_at:string;}
interface SafetyContext{location:SharedLocation;status:string;error:string;enabled:boolean;enable:()=>void;stop:()=>Promise<void>;feed:Feed;refreshFeed:()=>Promise<void>;browserEnabled:boolean;enableNotifications:()=>Promise<void>;announce:(key:string,title:string,detail:string)=>void;}
const initialFeed:Feed={advisories:[],subscription:{enabled:false,destinations:[]},polled_at:""};
const Context=createContext<SafetyContext|null>(null);
export const useLiveSafety=()=>{const context=useContext(Context);if(!context)throw new Error("Safety context unavailable");return context;};
export function LiveSafetyProvider({children}:{children:ReactNode}){
  const[location,setLocation]=useState<SharedLocation>({enabled:false}),[enabled,setEnabled]=useState(false),[status,setStatus]=useState("off"),[error,setError]=useState(""),[feed,setFeed]=useState(initialFeed),[browserEnabled,setBrowserEnabled]=useState(false),[banner,setBanner]=useState<{title:string;detail:string}|null>(null);
  const tracker=useRef<ReturnType<typeof createLocationTracker>|null>(null),seen=useRef(new Set<string>()),initialized=useRef(false),noticeSeen=useRef(new Set<string>()),notify=useRef(false);
  const traveler=accountAuth?.getMember()?.role==="traveler";
  function announce(key:string,title:string,detail:string){if(noticeSeen.current.has(key))return;noticeSeen.current.add(key);setBanner({title,detail});if(notify.current&&"Notification"in window&&Notification.permission==="granted")new Notification(title,{body:detail,tag:key});}
  async function refreshFeed(){setFeed(await travelRequest<Feed>("/safety/feed"));}
  useEffect(()=>{if(!traveler)return;let alive=true;async function load(){try{const result=await travelRequest<Feed>("/safety/feed");if(!alive)return;setFeed(result);if(initialized.current&&result.subscription.enabled)for(const advisory of result.advisories){if(!seen.current.has(advisory.id)&&(advisory.destination==="All"||result.subscription.destinations.includes(advisory.destination)))announce(advisory.id,(advisory.is_demo?"DEMO · ":"")+advisory.title,advisory.detail);}result.advisories.forEach(a=>seen.current.add(a.id));initialized.current=true;}catch{/* Safety page shows connection status. */}}void load();const poll=window.setInterval(()=>void load(),10000);return()=>{alive=false;clearInterval(poll);};},[traveler]);
  const[,tick]=useState(0);
  useEffect(()=>{if(!enabled)return;const timer=window.setInterval(()=>tick(value=>value+1),1000);return()=>clearInterval(timer);},[enabled]);
  useEffect(()=>()=>{tracker.current?.dispose();tracker.current=null;},[]);
  function getTracker(){
    if(!tracker.current)tracker.current=createLocationTracker({geolocation:navigator.geolocation,request:travelRequest,update:next=>{setLocation(next.location);setEnabled(next.enabled);setStatus(next.status);setError(next.error);}});
    return tracker.current;
  }
  async function stop(){await getTracker().stop();}
  function enable(){if(!traveler||!navigator.geolocation){setError("Location is unavailable in this browser.");return;}void getTracker().start();}
  const currentLocation=isFreshLocation(location)?location:{enabled:false};
  async function enableNotifications(){if(!("Notification"in window)){setError("Browser notifications are unavailable. In-app advisories remain available.");return;}const permission=await Notification.requestPermission();notify.current=permission==="granted";setBrowserEnabled(notify.current);if(!notify.current)setError("Browser notifications are disabled. Advisories remain in the safety center.");}
  return<Context.Provider value={{location:currentLocation,status,error,enabled,enable,stop,feed,refreshFeed,browserEnabled,enableNotifications,announce}}>{children}{traveler&&enabled&&<div className="location-sharing-indicator"><MapPin size={15}/>{status==="sharing"&&currentLocation.enabled?"Live trip tracking on":"Tracking: waiting for fresh GPS"}<a href="/safety" onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;event.preventDefault();window.history.pushState({},"","/safety");window.dispatchEvent(new PopStateEvent("popstate"));}}>View map</a><button onClick={()=>void stop()}>Stop</button></div>}{banner&&<aside className="travel-alert-toast"role="alert"><AlertTriangle/><div><strong>{banner.title}</strong><p>{banner.detail}</p><a href="/safety" onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;event.preventDefault();window.history.pushState({},"","/safety");window.dispatchEvent(new PopStateEvent("popstate"));}}>Open safety center</a></div><button aria-label="Dismiss advisory"onClick={()=>setBanner(null)}><X size={18}/></button></aside>}</Context.Provider>;
}
