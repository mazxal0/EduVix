import {useState} from "react";
import {useText} from "./language";
import {api} from "./model";
import {useData,useAction,ErrorLine} from "./ui";

export const providers={telemost:"Telemost",vk:"VK Calls",zoom:"Zoom"} as const;
export type Connection={provider:keyof typeof providers};
export function VideoSettings(){
 const t=useText(),a=useAction(),[rev,refresh]=useState(0);
 const path="/teacher/video";
 const {data,error}=useData<Connection[]>(path,rev);
 return <details className="card"><summary>{t("Video meetings")}</summary>
 <p className="muted">{t("Save a personal access token. Replace it when it expires. Access is checked when creating a meeting.")}</p>
 {data&&Object.entries(providers).map(([key,title])=>{
 const saved=data.some(row=>row.provider===key);
 return <form className="form" key={key} onSubmit={e=>{
 e.preventDefault();const form=e.currentTarget;
 const remove=(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="remove";
 const token=new FormData(form).get("token");
 void a.run(async()=>{await api(path+"/"+key,remove?"DELETE":"PUT",remove?{}:{token});form.reset();refresh(v=>v+1)});
 }}>
 <label>{t(title)} {saved?"✓ "+t("Saved"):""}<input name="token" autoComplete="off" type="password" placeholder={t("Access token")} minLength={10} maxLength={8192} required/></label>
 <div className="actions"><button disabled={a.busy} className="button">{t("Save")}</button>
 {saved&&<button disabled={a.busy} className="button" value="remove" formNoValidate>{t("Disconnect")}</button>}</div></form>})}
 <ErrorLine message={a.error||error}/></details>
}
