
import {LanguageProvider} from "./language";
import {headers} from "next/headers";
import {serverText,language} from "./server-language";
import {siteURL} from './seo';
import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import 'katex/dist/katex.min.css';
import './style.css';
import './studio.css';
import './select.css';
import './journal.css';
import './paper.css';
import './locale.css';
import './workspace.css';

export async function generateMetadata(){const tr=await serverText();return { metadataBase:siteURL(), title:{default:tr("EduVix — exam preparation"),template:'%s'}, description:tr("Build math and computer science tasks, run mock exams and track results."),applicationName:'EduVix',category:'education',formatDetection:{telephone:false},referrer:'no-referrer' };}

export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang=await language();return <html lang={lang} suppressHydrationWarning><head><script nonce={(await headers()).get("x-nonce")??undefined} dangerouslySetInnerHTML={{__html:"try{const t=localStorage.getItem('theme');document.documentElement.dataset.theme=(!t||t==='system')?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t}catch{}"}}/></head><body><LanguageProvider lang={lang}>{children}</LanguageProvider></body></html>;
}
