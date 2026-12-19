import { chromium } from '@playwright/test';
import {readFile} from 'node:fs/promises';
const logo='data:image/svg+xml;base64,'+(await readFile('app/icon.svg')).toString('base64');
const browser=await chromium.launch({channel:process.env.E2E_CHROME==='1'?'chrome':undefined});
try{
 const page=await browser.newPage({viewport:{width:1200,height:630}});
 await page.setContent('<style>body{margin:0;background:#f7f8fa;color:#18181b;padding:76px;font:650 46px Arial;letter-spacing:-2px}img{vertical-align:middle;margin-right:20px}h1{font-size:82px;letter-spacing:-4px;line-height:1.04;margin:80px 0 42px}span{color:#5b5bd6}p{font-size:32px;color:#62646e;font-weight:400;letter-spacing:-.7px}</style><img alt="" width="68" src="'+logo+'">EduVix<h1>Все занятия, ученики<br>и оплаты <span>в одном месте</span></h1><p>Рабочее пространство преподавателя</p>');
 await page.screenshot({path:'public/social-card.png'});
 for(const size of [192,512]){
 await page.setViewportSize({width:size,height:size});
 await page.setContent('<body style="margin:0"><img width="'+size+'" src="'+logo+'">');
 await page.screenshot({path:'public/app-'+size+'.png',omitBackground:true})
 }
}finally{await browser.close()}
