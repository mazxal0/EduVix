import {FAQList,faq,PublicShell} from '../public-site';
import {publicMetadata} from '../seo';
export const metadata=publicMetadata('FAQ — questions about EduVix','Registration, invitations, mock exams, attempts, grading and progress tracking.','/faq');
export default function Page(){
 const structured={'@context':'https://schema.org','@type':'FAQPage',mainEntity:faq.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))};
 return <PublicShell><section className="public-section public-prose"><div className="eyebrow">FAQ</div><h1>Getting started.</h1><FAQList/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structured).replace(/</g,'\\u003c')}}/></section></PublicShell>;
}

