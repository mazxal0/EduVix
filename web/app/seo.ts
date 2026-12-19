import type {Metadata} from 'next';
export function siteURL(){return new URL(process.env.SITE_URL || ('http://localhost:'+(process.env.WEB_PORT||'3001')));}
export function publicMetadata(title:string,description:string,path:string):Metadata{
 const url=new URL(path,siteURL());
 return {title,description,alternates:{canonical:url.href},robots:{index:!!process.env.SITE_URL,follow:true},openGraph:{title,description,url,siteName:'EduVix',locale:'ru_RU',type:'website',images:[{url:new URL('/social-card.png',siteURL()).href,width:1200,height:630,alt:'EduVix — рабочее пространство преподавателя'}]},twitter:{card:'summary_large_image',title,description,images:[new URL('/social-card.png',siteURL()).href]}};
}
export const privateMetadata:Metadata={robots:{index:false,follow:false},openGraph:{images:[]}};

