import {chromium} from 'playwright';
import fs from 'node:fs';
fs.mkdirSync('artifacts',{recursive:true});
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1200,height:850}});p.on('pageerror',e=>console.log(e.message));await p.goto('http://127.0.0.1:5174/inspect.html');await p.waitForFunction(()=>window.assetsLoaded===4,{},{timeout:120000});await p.screenshot({path:'artifacts/assets.png'});await b.close();
