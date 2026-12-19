import type {Translator} from "../messages";
import {serverText} from "../server-language";
import Link from 'next/link';
import {PublicShell} from '../public-site';
import {publicMetadata} from '../seo';
export async function generateMetadata(){const tr=await serverText();return publicMetadata(tr("Features EduVix — task builder and mock exams"),tr("A task bank with LaTeX, photos, shareable exams, retries, grading and progress charts."),'/features');}
const steps=(tr: Translator)=>[[tr("Plan a lesson"),tr("Pick a student and time. Rates and duration come from the student record.")],[tr("Record payment"),tr("Enter the amount received. Track partial payments, refunds and prepayments.")],[tr("Build a task bank"),tr("Add questions, formulas and images. Choose answer types, points and grading criteria.")],[tr("Prepare an assignment"),tr("Order tasks, set a timer and limit attempts. Choose when to reveal solutions.")],[tr("Invite a student"),tr("Send an invitation or a set link. Students sign in or register independently.")],[tr("Compare results"),tr("Review attempts, grade extended answers and track daily progress.")]];
export default async function Page(){
 const tr=await serverText();return <PublicShell><section className="public-section"><div className="eyebrow">{tr("Features")}</div><h1>{tr("Teaching tools.")}</h1><p className="public-lead">{tr("From your first lesson to homework review.")}</p><div className="feature-steps">{steps(tr).map(([title,text],i)=><article key={title}><span className="chapter">0{i+1}</span><h2>{title}</h2><p>{text}</p></article>)}</div><Link href="/login?register=1" className="button primary">{tr("Get started")}</Link></section></PublicShell>}

