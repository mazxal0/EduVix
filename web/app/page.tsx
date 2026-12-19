import {redirect} from 'next/navigation';
import {Landing} from './public-site';
import {siteURL} from './seo';
import {publicMetadata} from './seo';
export const metadata=publicMetadata('EduVix — расписание и учёт оплат для репетиторов','Расписание, ученики, оплата занятий, задания ЕГЭ и аналитика преподавателя.','/');
export default async function Page({searchParams}:{searchParams:Promise<{next?:string;register?:string}>}){
 const {next,register}=await searchParams;
 if(next||register)redirect('/login?'+new URLSearchParams({...typeof next==='string'?{next}:{},...register==='1'?{register:'1'}:{}}).toString());
 const description={'@context':'https://schema.org','@type':'WebSite',name:'EduVix',url:siteURL().href,inLanguage:'ru-RU',description:'Рабочее пространство репетитора с расписанием, заданиями и учётом оплат.'};
 return <><Landing/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(description).replace(/</g,'\\u003c')}}/></>;
}

