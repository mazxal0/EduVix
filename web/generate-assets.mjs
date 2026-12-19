import { chromium } from '@playwright/test';
import {readFile} from 'node:fs/promises';
const logo='data:image/svg+xml;base64,'+(await readFile('app/icon.svg')).toString('base64');
const browser=await chromium.launch({channel:process.env.E2E_CHROME==='1'?'chrome':undefined});
try{
 const page=await browser.newPage({viewport:{width:1200,height:630}});
 await page.setContent('<style>body{margin:0;background:#f7f5eb;color:#192f26;padding:76px;font:650 46px Arial;letter-spacing:-2px}img{vertical-align:middle;margin-right:20px}h1{font-size:84px;font-family:Georgia;letter-spacing:-4px;line-height:1.04;margin:80px 0 42px}span{color:#185840}p{font-size:32px;color:#62646e;font-weight:400;letter-spacing:-.7px}</style><img alt="" width="68" src="'+logo+'">EduVix<h1>Lessons in order.<br><span>Time to teach.</span></h1><p>Teacher workspace</p>');
 await page.screenshot({path:'public/social-card.png'});
 await page.locator("h1").evaluate(node=>node.innerHTML='Уроки по плану.<br><span>Время учить.</span>');
 await page.locator("p").evaluate(node=>node.textContent='Рабочее пространство преподавателя');
 await page.screenshot({path:'public/social-card-ru.png'});
 for(const size of [192,512]){
 await page.setViewportSize({width:size,height:size});
 await page.setContent('<body style="margin:0"><img width="'+size+'" src="'+logo+'">');
 await page.screenshot({path:'public/app-'+size+'.png',omitBackground:true})
 }
}finally{await browser.close()}
