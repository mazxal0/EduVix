import {siteURL} from './seo';
import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import 'katex/dist/katex.min.css';
import './style.css';
import './studio.css';
import './select.css';
import './journal.css';
import './paper.css';

export const metadata: Metadata = { metadataBase:siteURL(), title:{default:'EduVix — exam preparation',template:'%s'}, description:'Build math and computer science tasks, run mock exams and track results.',applicationName:'EduVix',category:'education',formatDetection:{telephone:false},referrer:'strict-origin-when-cross-origin' };

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:"try{const t=localStorage.getItem('theme');document.documentElement.dataset.theme=(!t||t==='system')?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t}catch{}"}}/></head><body>{children}</body></html>;
}
