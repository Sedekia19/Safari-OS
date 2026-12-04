import test from "node:test";
import assert from "node:assert/strict";
import{createLocationTracker,isFreshLocation}from"../src/locationTracking.ts";
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function harness(requestOverride){
  let success,failed,time=100000,watches=0;
  const cleared=[],calls=[],states=[];
  const geo={watchPosition:(ok,error)=>{success=ok;failed=error;watches++;return 7;},clearWatch:id=>cleared.push(id),getCurrentPosition:()=>{}};
  const request=async(path,body)=>{calls.push({path,body});if(requestOverride)return requestOverride(path,body);if(path.endsWith('/start'))return{sharing_id:'test-lease-with-explicit-consent'};return{location:{enabled:true,lat:body.lat,lng:body.lng,accuracy_m:body.accuracy_m,captured_at:body.captured_at,expires_at:new Date(time+120000).toISOString()}};};
  const tracker=createLocationTracker({geolocation:geo,request,update:s=>states.push(s),now:()=>time});
  return{tracker,calls,states,cleared,get watches(){return watches;},advance:n=>time+=n,fix:async(lat=-6.162)=>{success({timestamp:time,coords:{latitude:lat,longitude:39.192,accuracy:10}});await settle();},deny:async()=>{failed({code:1});await settle();}};
}
test('tracking never requests permission until explicit start, and repeated start opens one watch',async()=>{
  const h=harness();assert.equal(h.watches,0);assert.equal(h.calls.length,0);
  try{await Promise.all([h.tracker.start(),h.tracker.start()]);assert.equal(h.watches,1);assert.equal(h.calls[0].body.share_with_operations,true);await h.fix();assert.equal(h.states.at(-1).status,'sharing');h.advance(6000);await h.fix(-6.163);assert.equal(h.states.at(-1).location.lat,-6.163);}
  finally{h.tracker.dispose();}
});
test('stop clears GPS and position; late device callbacks cannot resume sharing',async()=>{
  const h=harness();await h.tracker.start();await h.fix();await h.tracker.stop();const count=h.calls.length;h.advance(10000);await h.fix(-6.2);assert.equal(h.calls.length,count);assert.deepEqual(h.cleared,[7]);assert.equal(h.states.at(-1).enabled,false);assert.deepEqual(h.states.at(-1).location,{enabled:false});
});
test('permission denial turns tracking off and revokes its consent lease',async()=>{
  const h=harness();await h.tracker.start();await h.deny();assert.equal(h.states.at(-1).enabled,false);assert.match(h.states.at(-1).error,/denied/);assert.ok(h.calls.some(call=>call.path.endsWith('/stop')));assert.deepEqual(h.cleared,[7]);
});
test('stopping during a pending upload never restores its late position',async()=>{
  let resolveUpload;const h=harness((path,body)=>path.endsWith('/start')?{sharing_id:'pending-test-lease'}:path.endsWith('/stop')?{}:new Promise(resolve=>{resolveUpload=()=>resolve({location:{enabled:true,lat:body.lat,lng:body.lng,expires_at:new Date(220000).toISOString()}});}));
  await h.tracker.start();await h.fix();await h.tracker.stop();resolveUpload();await settle();assert.deepEqual(h.states.at(-1).location,{enabled:false});assert.equal(h.states.at(-1).enabled,false);
});
test('expired, invalid or disabled positions are never shown as live',()=>{
  const point={enabled:true,lat:-6.162,lng:39.192,expires_at:new Date(220000).toISOString()};assert.equal(isFreshLocation(point,100000),true);assert.equal(isFreshLocation(point,220001),false);assert.equal(isFreshLocation({...point,lat:NaN},100000),false);assert.equal(isFreshLocation({...point,enabled:false},100000),false);
});
