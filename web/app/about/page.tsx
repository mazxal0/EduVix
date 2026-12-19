import Link from 'next/link';
import {PublicShell} from '../public-site';
import {publicMetadata} from '../seo';
export const metadata=publicMetadata('About EduVix EduVix','EduVix helps teachers and students prepare for math and computer science exams together.','/about');
export default function Page(){return <PublicShell><article className="public-section public-prose"><div className="eyebrow">About</div><h1>A space for focused practice.</h1><p className="public-lead">EduVix follows the way you teach. Assign work, let students practice and review results together.</p><h2>From practice to understanding</h2><p>Manage lessons, payments and grading in one place. Students can revisit each attempt and review your feedback.</p><h2>Teach your way</h2><p>EduVix supports short and extended answers, formulas, images, timers and retries. Choose when to reveal solutions.</p><h2>Progress you can discuss</h2><p>Daily charts and submission history guide your next lesson. Extended answers stay provisional until reviewed.</p><Link href="/features" className="button primary">Explore features</Link></article></PublicShell>}

