export interface SharedLocation {enabled:boolean;lat?:number;lng?:number;accuracy_m?:number;captured_at?:string;expires_at?:string;}
export interface TrackingState {enabled:boolean;status:string;error:string;location:SharedLocation;}
export function isFreshLocation(point:SharedLocation,now=Date.now()):boolean {
  return point.enabled&&Number.isFinite(point.lat)&&Number.isFinite(point.lng)&&Math.abs(point.lat!)<=90&&Math.abs(point.lng!)<=180&&!!point.expires_at&&Date.parse(point.expires_at)>now;
}
interface TrackerOptions {
  geolocation:Geolocation;
  request:(path:string,body:unknown)=>Promise<unknown>;
  update:(state:TrackingState)=>void;
  now?:()=>number;
}
/** No stored coordinates or automatic restart: each start is a new explicit consent lease. */
export function createLocationTracker({geolocation,request,update,now=Date.now}:TrackerOptions){
  let generation=0,active=false,stopping=false,lastAttempt=0,lastCaptured=0;
  let watch:number|null=null,timer:ReturnType<typeof setInterval>|null=null;
  let current:SharedLocation={enabled:false};
  const clear=()=>{if(watch!==null)geolocation.clearWatch(watch);if(timer!==null)clearInterval(timer);watch=null;timer=null;};
  async function stop(){
    const run=++generation;active=false;stopping=true;clear();current={enabled:false};
    update({enabled:false,status:"stopping",error:"",location:current});
    let error="";
    try{await request("/safety/location/stop",{authorized:true});}
    catch{error="Tracking stopped on this device. Reconnect to clear the shared fix immediately; it expires within two minutes.";}
    finally{stopping=false;if(run===generation)update({enabled:false,status:"off",location:current,error});}
  }
  async function start(){
    if(active||stopping)return;
    active=true;const run=++generation;lastAttempt=-Infinity;lastCaptured=0;current={enabled:false};
    const emit=(status:string,error="")=>{if(run===generation)update({enabled:active,status,error,location:current});};
    emit("requesting");
    let sharingId:string;
    try{const lease=await request("/safety/location/start",{authorized:true,share_with_operations:true}) as {sharing_id:string};sharingId=lease.sharing_id;}
    catch{if(run===generation){active=false;emit("off","Tracking could not start. Check your connection and try again.");}return;}
    if(run!==generation)return;
    let sending=false;
    const success=async(position:GeolocationPosition)=>{
      if(run!==generation||!active||sending||now()-lastAttempt<5000||position.timestamp<=lastCaptured)return;
      sending=true;lastAttempt=now();
      try{
        const result=await request("/safety/location",{sharing_id:sharingId,lat:position.coords.latitude,lng:position.coords.longitude,accuracy_m:position.coords.accuracy,captured_at:new Date(position.timestamp).toISOString(),consent:true}) as {location:SharedLocation};
        if(run===generation){current=result.location;lastCaptured=position.timestamp;emit("sharing");}
      }catch(error){emit("not_synced",error instanceof Error?error.message:"Your position could not be shared. Retrying while tracking is on.");}
      finally{sending=false;}
    };
    const failed=(failure:GeolocationPositionError)=>{
      if(run!==generation)return;
      if(failure.code===1){
        generation++;active=false;clear();current={enabled:false};
        update({enabled:false,status:"off",location:current,error:"Location permission was denied. Tracking stays off; you can still use the website."});
        void request("/safety/location/stop",{authorized:true}).catch(()=>{});
      }else emit("unavailable","Waiting for a GPS fix. Check device location services; tracking will retry.");
    };
    const options={enableHighAccuracy:true,maximumAge:0,timeout:15000};
    try{
      watch=geolocation.watchPosition(position=>void success(position),failed,options);
      if(run!==generation){clear();return;}
      timer=setInterval(()=>geolocation.getCurrentPosition(position=>void success(position),failed,options),15000);
    }catch{await stop();update({enabled:false,status:"off",location:{enabled:false},error:"Location services are unavailable in this browser."});}
  }
  // Unmounting cancels all local callbacks. Server fixes retain their short expiry.
  function dispose(){generation++;active=false;clear();}
  return{start,stop,dispose};
}
