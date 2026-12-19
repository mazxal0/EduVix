import {serverText} from "../server-language";
import Link from 'next/link';
import {PublicShell} from '../public-site';
import {publicMetadata} from '../seo';
export async function generateMetadata(){const tr=await serverText();return publicMetadata(tr("About EduVix"),tr("EduVix helps teachers and students prepare for math and computer science exams together."),'/about');}
export default async function Page(){
 const tr=await serverText();return <PublicShell><article className="public-section public-prose"><div className="eyebrow">{tr("About")}</div><h1>{tr("A space for focused practice.")}</h1><p className="public-lead">{tr("EduVix follows the way you teach. Assign work, let students practice and review results together.")}</p><h2>{tr("From practice to understanding")}</h2><p>{tr("Manage lessons, payments and grading in one place. Students can revisit each attempt and review your feedback.")}</p><h2>{tr("Teach your way")}</h2><p>{tr("EduVix supports short and extended answers, formulas, images, timers and retries. Choose when to reveal solutions.")}</p><h2>{tr("Progress you can discuss")}</h2><p>{tr("Daily charts and submission history guide your next lesson. Extended answers stay provisional until reviewed.")}</p><Link href="/features" className="button primary">{tr("Explore features")}</Link></article></PublicShell>}

