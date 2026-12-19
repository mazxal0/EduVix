import type {MetadataRoute} from 'next';
import {siteURL} from './seo';
export const dynamic='force-dynamic';
export default function sitemap():MetadataRoute.Sitemap{return ['/','/features','/about','/faq'].map(path=>({url:new URL(path,siteURL()).href,changeFrequency:'monthly',priority:path==='/'?1:0.7}));}

