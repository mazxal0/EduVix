import type {MetadataRoute} from 'next';
import {siteURL} from './seo';
export const dynamic='force-dynamic';
export default function robots():MetadataRoute.Robots{return {rules:{userAgent:'*',...(process.env.SITE_URL?{allow:'/',disallow:['/api/','/teacher','/student','/admin','/login','/join/','/share/']}:{disallow:'/'})},sitemap:new URL('/sitemap.xml',siteURL()).href};}

