const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Core=require('../mapnotes-core.js');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
const original={id:'p1',title:'100 Test Street',address:'100 Test Street, Test City, IN 00000',lat:39.77,lng:-86.16,icon:'🚪',color:'#475569',notes:[],tags:[]};
function runtime(existing=[original]){
 const memory=new Map([['mapnotes_ministry_pins_v2',JSON.stringify(existing)],['mapnotes_ministry_initialized_v2','true']]);
 const elements=new Map();
 function makeElement(){const cls=new Set();return {value:'',checked:false,textContent:'',innerHTML:'',style:{setProperty(){}},classList:{add(...a){a.forEach(x=>cls.add(x));},remove(...a){a.forEach(x=>cls.delete(x));},contains(a){return cls.has(a);},toggle(a,b){if(b===undefined)b=!cls.has(a);if(b)cls.add(a);else cls.delete(a);}},querySelectorAll:()=>[],getBoundingClientRect:()=>({right:0,bottom:0}),dataset:{}}}
 const document={documentElement:makeElement(),getElementById(id){if(!elements.has(id))elements.set(id,makeElement());return elements.get(id);},querySelectorAll:()=>[]};
 const context=vm.createContext({MapNotesCore:Core,TextEncoder,console,setTimeout:()=>1,clearTimeout(){},confirm:()=>true,prompt:()=>null,document,localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},window:{addEventListener(){}},navigator:{onLine:true},L:{divIcon:o=>o,marker:(position,options)=>({position,options,dragging:{enabled:()=>options.draggable},on(){return this},addTo(){return this},remove(){},getLatLng:()=>({lat:position[0],lng:position[1]})}),DomEvent:{stopPropagation(){}}},google:{maps:{Marker:class {constructor(o){this.options=o}addListener(){}setMap(){}} ,Size:class{},Point:class{}}}});
 vm.runInContext(script,context);
 vm.runInContext("renderSidebar=()=>{};openDrawer=id=>{selectedPinId=id;};showToast=()=>{};lMap={getCenter:()=>({lat:39.77,lng:-86.16}),getZoom:()=>18};",context);
 return {run:s=>vm.runInContext(s,context),memory,elements};
}
test('actual app marker sync defaults to locked in both Leaflet and Google Maps',()=>{
 const r=runtime();r.run('syncAllMarkers()');
 assert.equal(r.run('lMarkers.p1.dragging.enabled()'),false);
 r.run("engine='google';gMap={};syncAllMarkers()");
 assert.equal(r.run('gMarkers.p1.options.draggable'),false);
 assert.equal(r.run('pins[0].positionLocked'),true);
});
test('explicit relocation drafts do not persist until commit',()=>{
 const r=runtime();r.run("selectedPinId='p1';syncAllMarkers();beginRelocation();moveState.draft={lat:40,lng:-85};syncAllMarkers()");
 assert.equal(r.run('lMarkers.p1.dragging.enabled()'),true);assert.equal(r.run('pins[0].lat'),39.77);
 r.run('cancelRelocation(false)');assert.equal(r.run('pins[0].lat'),39.77);assert.equal(r.run('lMarkers.p1.dragging.enabled()'),false);
 r.run("selectedPinId='p1';beginRelocation();moveState.draft={lat:40,lng:-85};saveRelocation()");
 assert.equal(r.run('pins[0].lat'),40);assert.equal(r.run('pins[0].positionLocked'),true);assert.equal(JSON.parse(r.memory.get('mapnotes_ministry_pins_v2'))[0].lat,40);assert.equal(r.run('lMarkers.p1.dragging.enabled()'),false);
});
test('refreshing private DNC coordinates does not move a saved pin',()=>{
 const r=runtime([{...original,icon:'⛔',protectedDoNotCall:true}]);
 r.run("privateDncAddresses=[{address:'100 Test Street',city:'Test City',state:'IN',zip:'00000',lat:40,lng:-85}];materializeKnownDncPins(true);savePins()");
 assert.equal(r.run('pins.length'),1);assert.equal(r.run('pins[0].lat'),39.77);assert.equal(r.run('pins[0].icon'),'⛔');
});
test('backup core integration preserves history, preferences, locked coordinates and safety copy',()=>{
 const r=runtime([{...original,icon:'⛔',notes:[{id:'old',text:'old',time:'x'}]}]);
 r.run("serviceHours=3;showHouseNumbers=false;persistPrefs();writeSafetyBackup();");
 const snapshot=Core.readBackup(JSON.parse(r.memory.get('mapnotes_safety_backup_v3')));
 assert.equal(snapshot.pins[0].icon,'⛔');assert.equal(snapshot.pins[0].positionLocked,true);assert.equal(snapshot.pins[0].lat,39.77);assert.equal(snapshot.pins[0].notes[0].text,'old');assert.equal(snapshot.settings.showHouseNumbers,false);assert.equal(snapshot.serviceHours,3);
});

 test('native system picker adapter waits for completion and validates imports',async()=>{
 const r=runtime();
 r.run("window.AndroidBridge={openBackup(){window.opened=true;}};openBackupPicker(true)");
 assert.equal(r.run('window.opened'),true);
 assert.equal(r.run('backupValidateOnly'),true);
 r.run("window.mapnotesNativeResult({status:'cancelled',message:'File selection cancelled.'})");
 assert.equal(r.elements.get('backup-status').textContent,'File selection cancelled.');
 await r.run("window.mapnotesNativeImport('{invalid')");
 assert.match(r.elements.get('backup-status').textContent,/Backup not imported/);
 assert.equal(r.run('pins.length'),1);
 assert.equal(r.run('pins[0].lat'),39.77);
 });

test('native provider credential migration removes plaintext only after successful secure write',()=>{
 const r=runtime();r.memory.set('mapnotes_arcgis_api_key','synthetic-key');
 r.run("window.AndroidBridge={getMapCredential:()=>'',setMapCredential:()=>false}");
 assert.throws(()=>r.run("readMapCredential('mapnotes_arcgis_api_key')"),/migration failed/);
 assert.equal(r.memory.get('mapnotes_arcgis_api_key'),'synthetic-key');
 r.run("window.AndroidBridge.setMapCredential=()=>true");
 assert.equal(r.run("readMapCredential('mapnotes_arcgis_api_key')"),'synthetic-key');
 assert.equal(r.memory.has('mapnotes_arcgis_api_key'),false);
});

test('native share bypasses document picker and waits for external completion',async()=>{
 const r=runtime();r.run("window.showSaveFilePicker=()=>{throw Error('Share must bypass save picker')};window.AndroidBridge={shareBackup:(name,content)=>{window.shared={name,content};}};document.getElementById('backup-encrypt').checked=false");
 await r.run('exportBackup(true,true)');
 const shared=JSON.parse(r.run('JSON.stringify(window.shared)'));
 assert.match(shared.name,/\.mapnotes$/);assert.equal(Core.readBackup(JSON.parse(shared.content)).pins.length,1);
 assert.match(r.elements.get('backup-status').textContent,/Preparing backup/);
 assert.doesNotMatch(r.elements.get('backup-status').textContent,/verified/i);
});
test('alternate native restore uses the app chooser without changing stored records',()=>{
 const r=runtime();r.run("window.AndroidBridge={openBackup:()=>{throw Error('Wrong picker')},openSharedBackup:()=>{window.alternateOpened=true}};openBackupPicker(false,true)");
 assert.equal(r.run('window.alternateOpened'),true);assert.equal(r.run('pins[0].lat'),39.77);
});

test('native completion after recreation opens the backup panel without changing records',()=>{
 const r=runtime();r.run("document.getElementById('backup-modal').classList.add('hidden');window.mapnotesNativeResult({status:'error',message:'Backup interrupted before writing. Export again.'})");
 assert.equal(r.run("document.getElementById('backup-modal').classList.contains('hidden')"),false);
 assert.match(r.elements.get('backup-status').textContent,/interrupted/);assert.equal(r.run('pins[0].lat'),39.77);
});
test('native import after recreation reveals review but does not restore automatically',async()=>{
 const r=runtime();const incoming=Core.makeBackup({pins:[{...original,id:'pending-native'}],serviceHours:2});
 r.run("document.getElementById('backup-modal').classList.add('hidden')");
 await r.run('window.mapnotesNativeImport('+JSON.stringify(JSON.stringify(incoming))+')');
 assert.equal(r.run("document.getElementById('backup-modal').classList.contains('hidden')"),false);
 assert.equal(r.run("document.getElementById('backup-review').classList.contains('hidden')"),false);
 assert.equal(r.run('stagedBackup.pins[0].id'),'pending-native');assert.equal(r.run('pins[0].id'),'p1');
});
