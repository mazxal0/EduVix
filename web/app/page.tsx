import {headers} from "next/headers";
import {serverText} from "./server-language";
import {redirect} from 'next/navigation';
import {Landing} from './public-site';
import {siteURL} from './seo';
import {publicMetadata} from './seo';
export async function generateMetadata(){const tr=await serverText();return publicMetadata(tr("EduVix — scheduling and payments for tutors"),tr("Manage lessons, students, payments, exam tasks and progress."),'/');}
export default async function Page({searchParams}:{searchParams:Promise<{next?:string;register?:string}>}){
 const tr=await serverText();
 const {next,register}=await searchParams;
 if(next||register)redirect('/login?'+new URLSearchParams({...typeof next==='string'?{next}:{},...register==='1'?{register:'1'}:{}}).toString());
 const description={'@context':'https://schema.org','@type':'WebSite',name:'EduVix',url:siteURL().href,inLanguage:tr("en-GB"),description:tr("Tutor workspace for scheduling, assignments and payments.")};
 return <><Landing/><script nonce={(await headers()).get("x-nonce")??undefined} type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(description).replace(/</g,'\\u003c')}}/></>;
}

