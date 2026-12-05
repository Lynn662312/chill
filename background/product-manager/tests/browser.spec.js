import {test,expect} from '@playwright/test';
import {assetFiles,stations} from '../src/layout.js';
const snapshot=p=>p.evaluate(()=>window.careerSimEnvironment.getSnapshot());
async function ready(page){await page.goto('/');await expect(page.locator('#loading')).toHaveAttribute('data-loaded','4',{timeout:60000});}
test('full-screen world has three actual camera perspectives, stable position and camera-relative motion',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await ready(page);
 await expect(page.locator('.places,.bottom,.scene-card')).toHaveCount(0);
 expect(await page.locator('#world').boundingBox()).toEqual({x:0,y:0,width:1440,height:1000});
 let s=await snapshot(page);expect(s.mode).toBe('third');expect(s.avatarVisible).toBe(true);
 await page.screenshot({path:'artifacts/game-third-person.png'});
 const position=s.position;await page.locator('[data-camera="first"]').click();s=await snapshot(page);expect(s.mode).toBe('first');expect(s.avatarVisible).toBe(false);expect(s.position).toEqual(position);expect(s.camera[1]).toBeCloseTo(1.64,2);await expect(page.locator('#crosshair')).toBeVisible();
 await page.screenshot({path:'artifacts/game-first-person.png'});
 await page.locator('[data-camera="bird"]').click();s=await snapshot(page);expect(s.mode).toBe('bird');expect(s.position).toEqual(position);expect(s.camera[1]).toBeGreaterThan(15);
 await page.screenshot({path:'artifacts/game-bird-eye.png'});
 await page.locator('canvas').focus();await page.keyboard.press('2');await expect(page.locator('[data-camera="first"]')).toHaveAttribute('aria-pressed','true');
 await page.mouse.move(700,600);await page.mouse.down();await page.mouse.move(830,600,{steps:5});await page.mouse.up();s=await snapshot(page);expect(Math.abs(s.yaw)).toBeGreaterThan(.1);
 await page.keyboard.down('w');await expect.poll(async()=>Math.hypot((await snapshot(page)).position.x-position.x,(await snapshot(page)).position.z-position.z),{timeout:15000}).toBeGreaterThan(.02);await page.keyboard.up('w');expect(errors).toEqual([]);
});
test('controls explain shortcuts, dialogs pause movement, travel and recovery work',async({page})=>{
 await ready(page);await page.locator('#help-button').click();await expect(page.locator('#dialog-title')).toContainText('Make yourself');const before=(await snapshot(page)).position;await page.keyboard.down('w');await page.waitForTimeout(500);await page.keyboard.up('w');expect((await snapshot(page)).position).toEqual(before);expect((await snapshot(page)).paused).toBe(true);await page.keyboard.press('Escape');await expect(page.locator('dialog')).not.toBeVisible();await expect.poll(async()=>(await snapshot(page)).paused).toBe(false);
 await page.locator('#location-button').click();await page.locator('[data-location="research"]').click();await expect(page.locator('#current-location')).toHaveText('Research lounge');expect((await snapshot(page)).position).not.toEqual(before);
 await page.locator('#near-prompt').click();await expect(page.locator('#inspection-title')).toHaveText('Research lounge');await page.locator('#dismiss-inspection').click();
 await page.locator('#settings-button').click();await page.locator('#labels').uncheck();await page.locator('#light-select').selectOption('evening');await page.locator('#close-dialog').click();await expect(page.locator('#light-button')).toHaveAttribute('aria-label','Switch to daylight lighting');
 await page.locator('[data-camera="bird"]').click();await expect(page.locator('.world-marker:visible')).toHaveCount(0);
 await page.locator('#settings-button').click();await page.locator('#reset-position').click();expect((await snapshot(page)).position).toEqual({x:0,z:3.9});
 await page.locator('[data-camera="first"]').click();await page.locator('#settings-button').click();await page.locator('#lock-mouse').click();await expect.poll(async()=>(await snapshot(page)).locked).toBe(true);await page.keyboard.press('Escape');await expect.poll(async()=>(await snapshot(page)).locked).toBe(false);
});
test('mobile full-screen HUD and touch movement preserve access to camera controls',async({page})=>{
 await page.setViewportSize({width:390,height:844});await ready(page);await expect(page.locator('#touch-movement')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight)).toBe(true);
 await page.screenshot({path:'artifacts/game-mobile.png'});
 await page.locator('[data-camera="first"]').click();await expect(page.locator('#crosshair')).toBeVisible();
 const before=(await snapshot(page)).position;const button=page.locator('[data-direction="up"]');await button.dispatchEvent('pointerdown',{pointerId:1});await expect.poll(async()=>(await snapshot(page)).position.z,{timeout:15000}).toBeLessThan(before.z);await button.dispatchEvent('pointerup',{pointerId:1});
 await page.locator('#help-button').click();await expect(page.locator('dialog')).toBeVisible();await page.locator('#close-dialog').click();
 await page.locator('#location-button').click();await page.screenshot({path:'artifacts/game-mobile-map.png'});
 const map=await page.locator('.floor-map').boundingBox();for(const button of await page.locator('[data-location]').all()){const rect=await button.boundingBox();expect(rect.x).toBeGreaterThanOrEqual(map.x);expect(rect.x+rect.width).toBeLessThanOrEqual(map.x+map.width);}
 await page.locator('[data-location="launch"]').click();await expect(page.locator('#current-location')).toHaveText('Collaboration table');
});

test('new supplied models load, floor-plan travel preserves the view, and hidden HUD is recoverable',async({page})=>{
 const requests=[];page.on('request',request=>{if(request.url().endsWith('.glb'))requests.push(request.url().split('/').pop());});
 await ready(page);expect(requests.sort()).toEqual(assetFiles.map(a=>a.id+'.glb').sort());
 expect((await snapshot(page)).modelSources).toEqual(assetFiles.map(a=>a.source));
 await page.keyboard.press('2');
 for(const station of stations){await page.keyboard.press('m');await expect(page.locator('.floor-player')).toBeVisible();if(station.id==='manager')await page.screenshot({path:'artifacts/game-floor-map.png'});await page.locator(`[data-location="${station.id}"]`).click();await expect(page.locator('#current-location')).toHaveText(station.name);expect((await snapshot(page)).mode).toBe('first');}
 const before=await snapshot(page);await page.keyboard.press('h');await expect(page.locator('.game-hud')).toBeHidden();await expect(page.locator('#restore-hud')).toBeVisible();expect((await snapshot(page)).position).toEqual(before.position);expect((await snapshot(page)).paused).toBe(false);
 await page.keyboard.press('Escape');await expect(page.locator('.game-hud')).toBeVisible();
 await page.locator('#settings-button').click();await page.locator('#hide-interface').click();await expect(page.locator('dialog')).not.toBeVisible();await expect(page.locator('.game-hud')).toBeHidden();
 await page.locator('#restore-hud').click();await expect(page.locator('.game-hud')).toBeVisible();expect((await snapshot(page)).mode).toBe('first');
});
test('WebGL failure offers actionable recovery and location exploration',async({page})=>{
 await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(kind.startsWith('webgl'))return null;return get.call(this,kind,...args);};});await page.goto('/');await expect(page.locator('#fallback')).toBeVisible();await expect(page.locator('[data-camera="first"]')).toBeDisabled();await page.locator('#fallback-locations').click();await page.locator('[data-location="launch"]').click();await expect(page.locator('#inspection-title')).toHaveText('Collaboration table');
});
test('missing furniture is reported without blocking the world',async({page})=>{
 await page.route('**/models/workplace/hi3d-2026-12-05-4.glb',r=>r.fulfill({status:404,body:'missing'}));await page.goto('/');await expect(page.locator('#loading')).toHaveAttribute('data-loaded','3',{timeout:60000});await expect(page.locator('#loading')).toHaveAttribute('data-failed','1');await expect(page.locator('#retry-assets')).toBeVisible();await page.locator('[data-camera="first"]').click();expect((await snapshot(page)).mode).toBe('first');
});
