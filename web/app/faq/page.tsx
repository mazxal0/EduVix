import {headers} from "next/headers";
import {serverText} from "../server-language";
import {FAQList,faq,PublicShell} from '../public-site';
import {publicMetadata} from '../seo';
export async function generateMetadata(){const tr=await serverText();return publicMetadata(tr("FAQ — questions about EduVix"),tr("Registration, invitations, mock exams, attempts, grading and progress tracking."),'/faq');}
export default async function Page(){
 const tr=await serverText();
 const structured={'@context':'https://schema.org','@type':'FAQPage',mainEntity:faq(tr).map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))};
 return <PublicShell><section className="public-section public-prose"><div className="eyebrow">{tr("FAQ")}</div><h1>{tr("Getting started.")}</h1><FAQList/><script nonce={(await headers()).get("x-nonce")??undefined} type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structured).replace(/</g,'\\u003c')}}/></section></PublicShell>;
}

