import{useState}from"react";
import{Navigation}from"lucide-react";
import{Button}from"./components";
import{useLiveSafety}from"./LiveSafety";
import{useLocale}from"./Locale";
import LiveLocationMap from"./LiveLocationMap";
export default function TripTracking(){
  const live=useLiveSafety(),{t}=useLocale();const[consent,setConsent]=useState(false);
  const point=live.location,fresh=point.enabled;
  return<section className="card trip-tracking"><div className="section-title"><div><span className="eyebrow">{t("YOUR JOURNEY, YOUR CHOICE","SAFARI YAKO, CHAGUO LAKO")}</span><h2><Navigation size={22}/>{t("Optional live trip tracking","Ufuatiliaji wa safari wa hiari")}</h2></div><span className={`badge ${fresh?"success":"neutral"}`}role="status">{fresh?t("Tracking live","Ufuatiliaji unaendelea"):live.enabled?t("Waiting for GPS","Inasubiri GPS"):t("Tracking off","Ufuatiliaji umezimwa")}</span></div>
    <p>{t("See where you are as you travel. When you opt in, authorized SAFARI OS operations staff in your organization can view your latest position, even before an assistance request. Other travelers and accommodation providers cannot see it.","Ona mahali ulipo unaposafiri. Ukikubali, wasimamizi wa SAFARI OS wa shirika lako wenye ruhusa wanaweza kuona eneo lako la sasa hata kabla ya ombi la msaada. Wasafiri wengine na watoa malazi hawawezi kuliona.")}</p>
    <LiveLocationMap point={point}label={t("Your current position","Eneo lako la sasa")}/>
    {fresh&&<div className="tracking-position"><strong>{point.lat?.toFixed(5)}, {point.lng?.toFixed(5)}</strong><span>{t("Accuracy","Usahihi")}: ±{Math.round(point.accuracy_m??0)} m</span><span>{t("Last GPS update","GPS ya mwisho")}: {point.captured_at&&new Date(point.captured_at).toLocaleTimeString()}</span></div>}
    {!live.enabled&&<label className="check-field"><input type="checkbox"checked={consent}onChange={event=>setConsent(event.target.checked)}/>{t("I choose to share my live position with authorized operations while this website is open.","Nachagua kushiriki eneo langu la sasa na wasimamizi wenye ruhusa tovuti ikiwa wazi.")}</label>}
    {live.error&&<p className="auth-error"role="alert">{live.error}</p>}
    <div className="hub-actions">{live.enabled?<Button secondary onClick={()=>{setConsent(false);void live.stop();}}>{t("Stop tracking & clear my location","Zima ufuatiliaji na futa eneo langu")}</Button>:<Button disabled={!consent||live.status==="stopping"}onClick={live.enable}>{t("Start live tracking","Washa ufuatiliaji wa sasa")}</Button>}<a className="button secondary"href="/safety" onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;event.preventDefault();window.history.pushState({},"","/safety");window.dispatchEvent(new PopStateEvent("popstate"));}}>{t("Safety & assistance","Usalama na msaada")}</a></div>
    <p className="fine">{t("Off by default. GPS updates as you move; operations refreshes every 5 seconds. Keep the website open with location services and internet on. It cannot track a closed app or a powered-off device. Only the latest fix is stored; it expires after 2 minutes. Stopping or signing out clears it. No route history is saved.","Umezimwa mwanzoni. GPS husasishwa unaposogea; wasimamizi hupata taarifa kila sekunde 5. Tovuti iwe wazi, eneo na intaneti viwashwe. Haiwezi kufuatilia programu iliyofungwa au kifaa kilichozimwa. Eneo la mwisho pekee huhifadhiwa na huisha baada ya dakika 2. Kuzima au kutoka akauntini hulifuta. Hakuna historia ya njia inayohifadhiwa.")}</p>
  </section>;
}
