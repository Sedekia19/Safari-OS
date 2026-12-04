import { useCallback, useEffect, useState } from "react";
import { sessionFetch } from "./useSafari";

export interface Room { id:string;provider_id:string;active?:boolean;title:string;provider_name:string;destination:string;description:string;room_type:string;capacity:number;prices:Record<string,number>;amenities:string[];share_allowed:boolean;accessible:boolean;is_demo:boolean; }
export interface Stay {id:string;room_id:string;reference:string;room_title:string;provider_name:string;destination:string;check_in:string;check_out:string;guests:number;nights:number;kind:string;status:string;currency:string;cost_minor:number;paid_minor:number;outstanding_minor:number;share_open:boolean;payments:{id:string;reference:string;amount_minor:number;status:string}[];}
export interface ShareOffer {id:string;room_id:string;room_title:string;destination:string;check_in:string;check_out:string;beds_available:number;capacity:number;prices_per_bed:Record<string,number>;currency:string;total_per_place_minor:number;host_alias:string;is_owner:boolean;}
export interface SharingRequest {id:string;room_title:string;requester_alias:string;message:string;guests:number;status:string;is_host:boolean;}
export interface DestinationEntry {id:string;destination:string;kind:string;title:string;summary:string;detail:string;source_url:string;starts_at?:string;ends_at?:string;provider_id?:string;is_demo:boolean;}
export interface TravelState {rooms:Room[];reservations:Stay[];share_offers:ShareOffer[];share_requests:SharingRequest[];content:DestinationEntry[];is_demo:boolean;}
const empty:TravelState={rooms:[],reservations:[],share_offers:[],share_requests:[],content:[],is_demo:true};
export async function travelRequest<T>(path:string,body?:unknown):Promise<T>{
  const response=await sessionFetch(`/api${path}`,body===undefined?{cache:"no-store"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw new Error(typeof result.detail==="string"?result.detail:"Check your selections and try again.");return result as T;
}
export function useTravel(){
  const[data,setData]=useState<TravelState>(empty),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const refresh=useCallback(async()=>{const result=await travelRequest<TravelState>("/travel/state");setData(result);setLoading(false);},[]);
  useEffect(()=>{let alive=true;const load=async()=>{try{const result=await travelRequest<TravelState>("/travel/state");if(alive){setData(result);setLoading(false);}}catch(error){if(alive){setError(error instanceof Error?error.message:"Connection unavailable");setLoading(false);}}};void load();const timer=window.setInterval(()=>void load(),10000);return()=>{alive=false;clearInterval(timer);};},[]);
  async function action(path:string,body:unknown){setBusy(true);setError("");try{const result=await travelRequest<{travel?:TravelState}>(path,body);if(result.travel)setData(result.travel);else await refresh();return true;}catch(error){setError(error instanceof Error?error.message:"Request failed");return false;}finally{setBusy(false);}}
  return{data,loading,busy,error,setError,action,refresh};
}
export const dateAfter=(days:number)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Dar_es_Salaam",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(Date.now()+days*86400000));
