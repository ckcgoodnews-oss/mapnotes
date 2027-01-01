const test=require('node:test');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const C=require('../mapnotes-core.js');
const p=(id,extra={})=>({id,lat:39.76,lng:-86.15,title:'123 Test St',address:'123 Test St, Test City, IN 00000',icon:'🚪',color:'#475569',tags:[],notes:[],...extra});
test('legacy migration locks icons without coordinate changes',()=>{
 for(const icon of ['🚪','✅','🔄','📖','📄','🏠','🏢','⛔','⭐','custom']){
  const original=p(icon,{icon,positionLocked:false,notes:[{id:'n',time:'2026-01-02',text:'Synthetic visit'}]});
  const after=C.normalizePin(original);assert.equal(after.positionLocked,true);assert.equal(after.lat,original.lat);assert.equal(after.lng,original.lng);assert.equal(after.icon,original.icon);assert.deepEqual(after.notes,original.notes);
 }
});
test('exact restore fields, settings, private exclusions, history, no API keys',()=>{
 const pins=[p('a',{householder:'Synthetic Person',notes:[{id:'n',time:'2026-01-01',text:'note'}],visitHistory:[{at:'x',icon:'📖'}],followupDate:'2027-01-01',tags:['test']})];
 const raw=C.makeBackup({pins,serviceHours:2,serviceHourHistory:[{at:'x',hours:2}],privateDoNotCallAddresses:[{address:'123 Test St',city:'Test City',state:'IN',zip:'00000'}],settings:{provider:'carto',showLabels:false,houseFont:15,streetFont:17,roadOutlines:false,arcgisApiKey:'do-not-export'},center:{lat:39.7,lng:-86.1,zoom:19}});
 assert.ok(!JSON.stringify(raw).includes('do-not-export'));const decoded=C.readBackup(JSON.parse(JSON.stringify(raw)));assert.deepEqual(decoded.pins,C.normalizePins(pins));assert.equal(decoded.settings.provider,'carto');assert.equal(decoded.settings.streetFont,17);assert.equal(decoded.settings.roadOutlines,false);assert.equal(decoded.center.zoom,19);assert.equal(decoded.serviceHours,2);assert.equal(decoded.serviceHourHistory.length,1);assert.equal(decoded.privateDoNotCallAddresses.length,1);
 raw.pins[0].lat=40;assert.throws(()=>C.readBackup(raw),/integrity/);
});
test('reject invalid coordinates and duplicate IDs',()=>{
 assert.throws(()=>C.readBackup({pins:[p('a',{lat:NaN})]}),/coordinates/);
 assert.throws(()=>C.readBackup({pins:[p('a'),p('a')]}),/Duplicate/);
 assert.throws(()=>C.readBackup({version:999,pins:[]}),/version/);
});
test('merge preserves current coordinates and DNC with same ID or normalized address',()=>{
 const a=p('old',{icon:'⛔',notes:[{id:'n',text:'existing',time:'a'}]});const b=p('different',{address:'123 Test Street, Test City, IN 00000',lat:40,icon:'✅',notes:[{id:'n',text:'additional',time:'b'}]});
 const merged=C.mergePins([a],[b],'merge');assert.equal(merged.length,1);assert.equal(merged[0].lat,a.lat);assert.equal(merged[0].id,'old');assert.equal(merged[0].icon,'⛔');assert.equal(merged[0].notes.length,2);assert.equal(merged[0].positionLocked,true);assert.notEqual(merged[0].notes[0].id,merged[0].notes[1].id);
 assert.equal(C.mergePins([a,p('other',{address:'456 Different St, Test City'})],[],'replace').length,1);
});
test('old backups restore and invalid private list rejected',()=>{
 assert.equal(C.readBackup([p('a')]).pins[0].positionLocked,true);
 assert.equal(C.readBackup({version:2,pins:[p('a')],serviceHours:4}).serviceHours,4);
 assert.throws(()=>C.readBackup({pins:[],privateDoNotCallAddresses:[{address:'not numbered'}]}),/exclusion/);
});
test('provider tile coordinates and credentials',()=>{
 const u=C.layerURLs('arcgis fixture','carto fixture');
 assert.match(u.imagery,/\{z\}\/\{y\}\/\{x\}/);
 assert.match(u.arcgisLabels,/arcgis\/imagery\/labels\/static\/tile\/\{z\}\/\{y\}\/\{x\}\?token=arcgis%20fixture/);
 assert.match(u.cartoLabels,/\{z\}\/\{x\}\/\{y\}\{r\}\.png\?api_key=carto%20fixture/);
 assert.equal(C.layerURLs().cartoLabels,null);
});
test('AES-GCM password backup round trip and wrong password rejection',async()=>{
 const raw=C.makeBackup({pins:[p('a')],serviceHours:2});const encrypted=await C.encryptBackup(raw,'synthetic-password-123',webcrypto);
 assert.ok(!JSON.stringify(encrypted).includes('123 Test St'));
 const result=await C.decryptBackup(encrypted,'synthetic-password-123',webcrypto);assert.equal(result.pins[0].id,'a');
 await assert.rejects(C.decryptBackup(encrypted,'not-the-password',webcrypto),/Incorrect password/);
});

test('house-label collision rejects neighboring cells and respects font-dependent dimensions',()=>{
 const boxes=[];assert.equal(C.placeLabel(boxes,{x:29,y:19,width:45,height:24}),true);
 assert.equal(C.placeLabel(boxes,{x:31,y:21,width:45,height:24}),false);
 assert.equal(C.placeLabel(boxes,{x:90,y:19,width:45,height:24}),true);
 assert.equal(C.placeLabel(boxes,{x:130,y:19,width:70,height:32}),false);
 assert.equal(boxes.length,2);
});

test('explicit Indiana provider survives settings and backup normalization',()=>{
 const raw=C.makeBackup({pins:[],settings:{provider:'indiana',view:'hybrid'}});
 assert.equal(C.readBackup(raw).settings.provider,'indiana');
});
