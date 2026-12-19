import {serverText} from "./server-language";
import type {Metadata} from 'next';
export function siteURL(){return new URL(process.env.SITE_URL || ('http://localhost:'+(process.env.WEB_PORT||'3001')));}
export async function publicMetadata(title:string,description:string,path:string):Promise<Metadata>{
 const tr=await serverText();
 const url=new URL(path,siteURL());
 return {title,description,alternates:{canonical:url.href},robots:{index:!!process.env.SITE_URL,follow:true},openGraph:{title,description,url,siteName:'EduVix',locale:tr('en_GB'),type:'website',images:[{url:new URL(tr('en-GB')==='ru-RU'?'/social-card-ru.png':'/social-card.png',siteURL()).href,width:1200,height:630,alt:tr('EduVix — teacher workspace')}]},twitter:{card:'summary_large_image',title,description,images:[new URL(tr('en-GB')==='ru-RU'?'/social-card-ru.png':'/social-card.png',siteURL()).href]}};
}
export const privateMetadata:Metadata={robots:{index:false,follow:false},openGraph:{images:[]}};

