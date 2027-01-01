// Run with Node 18+ and Playwright installed: node --test tests/browser.test.cjs
// All external tiles/GIS requests are intercepted by this test; no claims of live provider rendering.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const Core=require('../mapnotes-core.js');
const root=path.join(__dirname,'..');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');
const icons=['🚪','✅','🔄','📖','📄','🏠','🏢','⛔','⭐'];
const seeds=icons.map((icon,i)=>({id:'fixture-'+i,address:(100+i)+' Fixture St, Test City, IN 00000',title:(100+i)+' Fixture St',lat:39.7684+i*.00004,lng:-86.1581+i*.00004,icon,color:'#475569',tags:['fixture'],notes:[{id:'note-'+i,text:'Synthetic visit',time:'2026-12-31'}]}));
test('MapNotes browser regression with deterministic external fixtures',async t=>{
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}
  const type={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(file)]||'text/plain';res.setHeader('Content-Type',type);res.end(fs.readFileSync(file));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 t.after(()=>server.close());
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();});
 const ctx=await browser.newContext({viewport:{width:412,height:915},acceptDownloads:true,serviceWorkers:'block'});
 const requested=[],errors=[];let failLabels=false;
 const waitRequest=async predicate=>{for(let i=0;i<100;i++){if(requested.some(predicate))return;await new Promise(r=>setTimeout(r,50));}throw Error('Expected tile request was not observed')};
 await ctx.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
  requested.push(u.href);
  if(u.pathname.includes('Road_Centerlines')){
   const b=JSON.parse(u.searchParams.get('geometry')),x=(b.xmin+b.xmax)/2,y=(b.ymin+b.ymax)/2,dx=(b.xmax-b.xmin)*.22;
   return route.fulfill({json:{features:[{attributes:{st_name:'Fixture',st_postyp:'Street'},geometry:{paths:[[[x-dx,y],[x+dx,y]]]}}]},headers:{'access-control-allow-origin':'*'}});
  }
  if(u.pathname.includes('Address_Points')){
   const b=JSON.parse(u.searchParams.get('geometry')),x=(b.xmin+b.xmax)/2,y=(b.ymin+b.ymax)/2;
   return route.fulfill({json:{features:[{attributes:{add_number:777,st_name:'Synthetic',st_postyp:'Lane',post_comm:'Test City',state:'IN',post_code:'00000'},geometry:{x:x+(b.xmax-b.xmin)*.16,y:y+(b.ymax-b.ymin)*.14}}]},headers:{'access-control-allow-origin':'*'}});
  }
  if(u.pathname.includes('/tile/')||u.hostname.includes('cartocdn')||u.hostname==='tile.openstreetmap.org'){
   if(failLabels&&u.pathname.includes('/imagery/labels/'))return route.fulfill({status:503,body:'test provider unavailable'});
   return route.fulfill({contentType:'image/png',body:png});
  }
  return route.fulfill({json:{elements:[]},headers:{'access-control-allow-origin':'*'}});
 });
 await ctx.addInitScript(({seeds})=>{
  window.showSaveFilePicker=undefined;
  if(!localStorage.getItem('test-initialized')){
   localStorage.setItem('test-initialized','1');localStorage.setItem('mapnotes_ministry_pins_v2',JSON.stringify(seeds));
   localStorage.setItem('mapnotes_ministry_initialized_v2','true');localStorage.setItem('mapnotes_ministry_hours_v2','4');
   localStorage.setItem('mapnotes_center_v1',JSON.stringify({lat:39.7684,lng:-86.1581,zoom:18}));
  }
 },{seeds});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(origin);
 await page.waitForFunction(()=>typeof lMap!=='undefined'&&lMap&&Object.keys(lMarkers).length===9);
 await page.waitForSelector('.indiana-road-label');
 await page.waitForSelector('.house-num-label');
 assert.match(await page.locator('.indiana-road-label').first().textContent(),/Fixture Street/);
 assert.match(await page.locator('.house-num-label').first().textContent(),/777/);
 const old=await page.evaluate(()=>pins.map(({id,lat,lng})=>({id,lat,lng})));
 assert.equal(await page.evaluate(()=>pins.every(p=>p.positionLocked)&&Object.values(lMarkers).every(m=>!m.dragging.enabled())),true);
 await page.evaluate(()=>{document.getElementById('left-sidebar').dataset.closed='true';lMap.panBy([10,10]);});
 for(const z of [16,17,18,19,20,21]){
  await page.evaluate(z=>lMap.setView([39.7684,-86.1581],z,{animate:false}),z);
  await page.waitForFunction(()=>regionalRoadMode&&document.querySelector('.indiana-road-label'));
 }
 assert.deepEqual(await page.evaluate(()=>pins.map(({id,lat,lng})=>({id,lat,lng}))),old);
 await page.evaluate(()=>openDrawer('fixture-0'));
 await page.locator('#btn-move-pin').click();
 assert.equal(await page.evaluate(()=>lMarkers['fixture-0'].dragging.enabled()),true);
 await page.evaluate(()=>{moveState.draft={lat:39.77,lng:-86.16};syncAllMarkers();});
 await page.locator('#cancel-new-position').click();
 assert.deepEqual(await page.evaluate(()=>({lat:pins[0].lat,lng:pins[0].lng})),{lat:old[0].lat,lng:old[0].lng});
 await page.locator('#btn-move-pin').click();await page.evaluate(()=>{moveState.draft={lat:39.77,lng:-86.16};syncAllMarkers();});
 await page.locator('#save-new-position').click();
 assert.equal(await page.evaluate(()=>pins[0].lat===39.77&&pins[0].positionLocked&&!lMarkers['fixture-0'].dragging.enabled()),true);
 await page.locator('#close-drawer-btn').click();
 await page.evaluate(()=>{mapView='hybrid';showLabels=true;arcgisApiKey='fixture-key';prefs.provider='arcgis';activateProvider('arcgis');});
 await page.waitForFunction(()=>lStreetLabelLayer&&lStreetLabelLayer._url.includes('imagery/labels'));
 await waitRequest(u=>u.includes('imagery/labels/static/tile/'));
 await page.evaluate(()=>{cartoApiKey='fixture-carto';prefs.provider='carto';activateProvider('carto');});
 await page.waitForFunction(()=>lStreetLabelLayer&&lStreetLabelLayer._url.includes('/{z}/{x}/{y}'));
 await waitRequest(u=>u.includes('voyager_only_labels'));
 await page.evaluate(()=>{prefs.provider='osm';mapView='street';activateProvider('osm');});
 assert.equal(await page.evaluate(()=>activeProvider==='osm'&&pins[0].lat===39.77&&!lMarkers['fixture-0'].dragging.enabled()),true);
 await page.setViewportSize({width:915,height:412});
 assert.equal(await page.evaluate(()=>pins[0].lat===39.77),true);
 await page.evaluate(()=>{prefs.provider='arcgis';arcgisApiKey='fixture-failing-key';cartoApiKey='';mapView='hybrid';showLabels=true;});
 failLabels=true;
 await page.evaluate(()=>activateProvider('arcgis'));
 try { await page.waitForFunction(()=>activeProvider==='osm'); } catch(error) { console.error('Fallback diagnostics',await page.evaluate(()=>({activeProvider,fallbackStage,layerGeneration,retries:[...tileRetried],online:navigator.onLine,status:document.getElementById('map-provider-status').textContent})),errors,requested.slice(-8)); throw error; } failLabels=false;
 await page.evaluate(()=>{arcgisApiKey='';prefs.provider='arcgis';mapView='hybrid';activateProvider('arcgis');openBackupPanel();});
 const downloadEvent=page.waitForEvent('download');await page.locator('#backup-local').click();const download=await downloadEvent;
 const downloadPath=await download.path();const backup=JSON.parse(fs.readFileSync(downloadPath,'utf8'));
 assert.equal(Core.readBackup(backup).pins.length,9);assert.equal(backup.pins[0].lat,39.77);assert.equal(backup.pins[7].icon,'⛔');
 const incoming=Core.makeBackup({pins:[{...seeds[0],lat:40,notes:[{id:'extra',text:'More history',time:'2027'}]},{...seeds[7],icon:'✅'}],serviceHours:7,settings:{provider:'arcgis',showHouseNumbers:false},center:{lat:39.77,lng:-86.16,zoom:18}});
 await page.locator('#input-import').setInputFiles({name:'fixture.mapnotes',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(incoming))});
 await page.waitForSelector('#backup-review',{state:'visible'});
 await page.locator('#backup-apply').click();
 assert.equal(await page.evaluate(()=>pins.find(p=>p.id==='fixture-0').lat),39.77);
 assert.equal(await page.evaluate(()=>pins.find(p=>p.id==='fixture-0').notes.length),2);
 assert.equal(await page.evaluate(()=>pins.find(p=>p.id==='fixture-7').icon),'⛔');
 assert.ok(await page.evaluate(()=>localStorage.getItem('mapnotes_safety_backup_v3')));
 await page.reload();await page.waitForFunction(()=>typeof lMap!=='undefined'&&lMap&&pins.length===9);
 assert.equal(await page.evaluate(()=>pins[0].lat===39.77&&pins.every(p=>p.positionLocked)&&showHouseNumbers===false),true);
 assert.deepEqual(errors,[]);
 console.log('Browser verified: 9 markers, 6 zoom levels, GIS street/house labels, intentional move/cancel, mocked ArcGIS/CARTO/OSM failure fallback, landscape layout, full backup export/merge, reload persistence.');
});
