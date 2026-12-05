import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const windowsChrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
export default defineConfig({testDir:'./tests',testMatch:'browser.spec.js',workers:1,timeout:90000,use:{baseURL:'http://127.0.0.1:5175',headless:true,viewport:{width:1440,height:1000},launchOptions:{executablePath:process.env.CHROME_PATH||(existsSync(windowsChrome)?windowsChrome:undefined),args:['--use-gl=angle','--enable-unsafe-swiftshader','--use-angle=swiftshader']}},webServer:{command:'npm run dev',url:'http://127.0.0.1:5175',reuseExistingServer:true},reporter:'list'});
