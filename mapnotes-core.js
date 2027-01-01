/* Shared persistence, map-provider and backup primitives. No network or DOM access. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MapNotesCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = 3;
  const PROVIDERS = ['arcgis','indiana','carto','google','osm'];
  const DEFAULTS = {provider:'arcgis',view:'hybrid',showLabels:true,showHouseNumbers:true,showMarkers:true,autoFallback:true,houseFont:10,streetFont:13,roadOutlines:true,highContrast:true,defaultZoom:16};
  const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clone = value => JSON.parse(JSON.stringify(value));
  const cleanStr = v => typeof v === 'string' ? v : '';
  const goodCoordinates = (lat,lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=85.051129 && Math.abs(lng)<=180;
  const clamp = (v,min,max,d) => Number.isFinite(Number(v)) ? Math.max(min,Math.min(max,Number(v))) : d;
  function normalizeSettings(s) {
    s = isObject(s) ? s : {};
    const out = {...DEFAULTS};
    if (PROVIDERS.includes(s.provider)) out.provider=s.provider;
    if (['hybrid','satellite','street'].includes(s.view)) out.view=s.view;
    for (const k of ['showLabels','showHouseNumbers','showMarkers','autoFallback','highContrast','roadOutlines']) if (typeof s[k]==='boolean') out[k]=s[k];
    out.houseFont=clamp(s.houseFont,9,20,10);
    out.streetFont=clamp(s.streetFont,10,22,13);
    out.defaultZoom=clamp(s.defaultZoom,2,21,16);
    if (out.provider==='osm') out.view='street';
    return out;
  }
  function normalizeCenter(v) {
    return isObject(v) && goodCoordinates(v.lat,v.lng) && Number.isFinite(v.zoom) ? {lat:v.lat,lng:v.lng,zoom:clamp(v.zoom,2,21,16)} : null;
  }
  function dnc(p) { return !!p && (p.protectedDoNotCall===true || p.icon==='⛔'); }
  function normalizePin(raw) {
    if (!isObject(raw) || !goodCoordinates(raw.lat,raw.lng) || typeof raw.id!=='string' || !raw.id.trim()) throw Error('Invalid saved property ID or coordinates');
    if (raw.notes != null && !Array.isArray(raw.notes)) throw Error('Invalid visit notes');
    if (raw.tags != null && !Array.isArray(raw.tags)) throw Error('Invalid property tags');
    const p={...clone(raw),id:raw.id,title:cleanStr(raw.title),address:cleanStr(raw.address),householder:cleanStr(raw.householder),followupDate:cleanStr(raw.followupDate),icon:cleanStr(raw.icon)||'🚪',color:/^#[0-9a-f]{6}$/i.test(raw.color||'')?raw.color:'#475569',positionLocked:true};
    p.tags=(raw.tags||[]).map(t=>{if(typeof t!=='string')throw Error('Invalid property tag');return t});
    p.notes=(raw.notes||[]).map((n,i)=>{if(!isObject(n)||typeof n.text!=='string')throw Error('Invalid visit note');return {...n,id:cleanStr(n.id)||'legacy-note-'+i,text:n.text,time:cleanStr(n.time)}});
    p.visitHistory=Array.isArray(raw.visitHistory)?clone(raw.visitHistory):[];
    if (dnc(p)){p.icon='⛔';p.color='#dc2626';}
    return p;
  }
  function normalizePins(values) {
    if(!Array.isArray(values)||values.length>100000)throw Error('Invalid property list');
    const ids=new Set();
    return values.map(p=>{const x=normalizePin(p);if(ids.has(x.id))throw Error('Duplicate property ID');ids.add(x.id);return x});
  }
  const addrKey = text => cleanStr(text).normalize('NFKC').toUpperCase().replace(/[^A-Z0-9# ]/g,' ').replace(/\b(STREET|ROAD|AVENUE|DRIVE|LANE|COURT|BOULEVARD|PLACE|NORTH|SOUTH|EAST|WEST)\b/g,w=>({STREET:'ST',ROAD:'RD',AVENUE:'AVE',DRIVE:'DR',LANE:'LN',COURT:'CT',BOULEVARD:'BLVD',PLACE:'PL',NORTH:'N',SOUTH:'S',EAST:'E',WEST:'W'})[w]).replace(/\s+/g,' ').trim();
  function propertyKey(p) {const s=addrKey(p.address);return /^\d+\S*\s+\S/.test(s)?s:'';}
  function addressParts(p){
    const parts=cleanStr(p.address).split(',').map(s=>s.trim()).filter(Boolean);
    if(/^\d+[A-Za-z]?$/.test(parts[0]||'')&&parts.length>1)parts.splice(0,2,parts[0]+' '+parts[1]);
    const street=addrKey(parts[0]||''),rest=addrKey(parts.slice(1).join(' '));
    const zip=(rest.match(/\b\d{5}\b/)||[])[0]||'';
    const city=addrKey(parts[1]||'').replace(/\b(?:IN|INDIANA|US|USA|UNITED STATES)\b/g,'').replace(/\b\d{5}(?:\s+\d{4})?\b/g,'').trim();
    return {street,zip,city};
  }
  function sameProperty(a,b){
    if(a.id&&a.id===b.id)return true;
    const key=propertyKey(a);if(key&&key===propertyKey(b))return true;
    const x=addressParts(a),y=addressParts(b);
    if(!/^\d+\S*\s+\S/.test(x.street)||x.street!==y.street)return false;
    // Unit designators remain part of the street key. Match only with a locality too.
    return !!((x.zip&&x.zip===y.zip)||(x.city&&x.city===y.city));
  }
  function locateExisting(pins,candidate){return pins.find(p=>sameProperty(p,candidate));}
  function mergeRecords(a,b) {
    const out={...b,...a,positionLocked:true};
    out.tags=[...new Set([...a.tags,...b.tags])];
    const notes=new Set();const ids=new Set();out.notes=[];
    for(const n of [...a.notes,...b.notes]){
      const key=JSON.stringify([n.id,n.text,n.time]);if(notes.has(key))continue;notes.add(key);
      let id=n.id;while(ids.has(id))id+='-import';ids.add(id);out.notes.push({...n,id});
    }
    const h=new Set();out.visitHistory=[...a.visitHistory,...b.visitHistory].filter(v=>{const k=canonical(v);if(h.has(k))return false;h.add(k);return true});
    if(dnc(a)||dnc(b)){out.icon='⛔';out.color='#dc2626';out.protectedDoNotCall=!!(a.protectedDoNotCall||b.protectedDoNotCall);}
    for(const key of ['householder','followupDate','title','address']) if(!out[key] && b[key])out[key]=b[key];
    return out;
  }
  function mergePins(current,incoming,mode='merge') {
    current=normalizePins(current); incoming=normalizePins(incoming);
    const out=mode==='replace'?current.filter(dnc):current;
    for(const item of incoming){
      const idx=out.findIndex(p=>sameProperty(p,item));
      if(idx<0)out.push(item); else out[idx]=mergeRecords(out[idx],item);
    }
    return out;
  }
  function normalizePrivate(entries) {
    if(!Array.isArray(entries)||entries.length>100000)throw Error('Invalid private Do Not Call list');
    return entries.map(e=>{
      if(!isObject(e)||typeof e.address!=='string'||!/^\s*\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?(?:\s+1\/2)?\s+\S+/.test(e.address)||(!cleanStr(e.city).trim()&&!/^\d{5}/.test(cleanStr(e.zip))))throw Error('Invalid private exclusion address');
      const r={...clone(e),address:e.address.trim(),city:cleanStr(e.city),state:cleanStr(e.state),zip:cleanStr(e.zip)};
      if(!goodCoordinates(r.lat,r.lng)){delete r.lat;delete r.lng;}
      return r;
    });
  }
  function mergePrivate(a,b){
    const result=new Map();for(const e of [...normalizePrivate(b),...normalizePrivate(a)]){const k=[e.address,e.city,e.state,e.zip].map(addrKey).join('|');result.set(k,{...result.get(k),...e});}return [...result.values()];
  }
  function canonical(v) {
    if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
    if(isObject(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
    return JSON.stringify(v);
  }
  // CRC32 detects accidental corruption, not malicious modification. Encryption adds authentication.
  function checksum(value){
    let crc=-1;const bytes=new TextEncoder().encode(canonical(value));
    for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    return ((crc^-1)>>>0).toString(16).padStart(8,'0');
  }
  function makeBackup(data){
    const body={kind:'mapnotes-backup',version:VERSION,exportedAt:new Date().toISOString(),pins:normalizePins(data.pins),serviceHours:Number.isFinite(data.serviceHours)&&data.serviceHours>=0?data.serviceHours:0,privateDoNotCallAddresses:normalizePrivate(data.privateDoNotCallAddresses||[]),settings:normalizeSettings(data.settings),center:normalizeCenter(data.center)};
    if(Array.isArray(data.serviceHourHistory))body.serviceHourHistory=clone(data.serviceHourHistory);
    return {...body,integrity:{algorithm:'crc32',value:checksum(body)}};
  }
  function readBackup(raw){
    if(Array.isArray(raw))raw={pins:raw,version:1};
    if(!isObject(raw)||!Array.isArray(raw.pins))throw Error('Choose a MapNotes backup file');
    if(raw.version!=null && ![1,2,3].includes(raw.version))throw Error('Unsupported backup version');
    if(raw.version===3){const {integrity,...body}=raw;if(raw.kind!=='mapnotes-backup'||!integrity||integrity.algorithm!=='crc32'||checksum(body)!==integrity.value)throw Error('Backup integrity check failed');}
    if(raw.serviceHours!=null&&(!Number.isFinite(raw.serviceHours)||raw.serviceHours<0))throw Error('Invalid service hours');
    return {version:raw.version||1,exportedAt:cleanStr(raw.exportedAt),pins:normalizePins(raw.pins),serviceHours:raw.serviceHours,privateDoNotCallAddresses:normalizePrivate(raw.privateDoNotCallAddresses||[]),settings:raw.settings?normalizeSettings(raw.settings):null,center:normalizeCenter(raw.center),serviceHourHistory:Array.isArray(raw.serviceHourHistory)?clone(raw.serviceHourHistory):null};
  }
  const to64 = bytes => {let s='';for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return btoa(s)};
  const from64 = s => Uint8Array.from(atob(s), c=>c.charCodeAt(0));
  async function keyFor(password,salt,crypto){
    if(!crypto||!crypto.subtle)throw Error('Encryption requires a secure browser context');
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function encryptBackup(backup,password,crypto=globalThis.crypto){
    if(typeof password!=='string'||password.length<12)throw Error('Use a backup password of at least 12 characters');
    if(!crypto||!crypto.subtle)throw Error('Encryption requires a secure browser context');
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await keyFor(password,salt,crypto);
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('mapnotes-encrypted-v3')},key,new TextEncoder().encode(JSON.stringify(backup)));
    return {kind:'mapnotes-encrypted',version:3,kdf:'PBKDF2-SHA256',iterations:600000,cipher:'AES-GCM-256',salt:to64(salt),iv:to64(iv),data:to64(new Uint8Array(cipher))};
  }
  async function decryptBackup(raw,password,crypto=globalThis.crypto){
    if(!isObject(raw)||raw.kind!=='mapnotes-encrypted'||raw.version!==3||raw.kdf!=='PBKDF2-SHA256'||raw.iterations!==600000||raw.cipher!=='AES-GCM-256')throw Error('Unsupported encrypted backup');
    try {
      const salt=from64(raw.salt),iv=from64(raw.iv),data=from64(raw.data);
      if(salt.length!==16||iv.length!==12||data.length<16)throw Error('Invalid encryption parameters');
      const key=await keyFor(password,salt,crypto);
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('mapnotes-encrypted-v3')},key,data);
      return readBackup(JSON.parse(new TextDecoder().decode(plain)));
    }catch(e){throw Error('Incorrect password or damaged encrypted backup');}
  }
  // Presentation-only collision boxes never alter stored geographic coordinates.
  function placeLabel(boxes,box) {
    if(boxes.some(other=>Math.abs(other.x-box.x)<(other.width+box.width)/2+4 && Math.abs(other.y-box.y)<(other.height+box.height)/2+4)) return false;
    boxes.push(box);return true;
  }
  function layerURLs(arcgisKey='',cartoKey=''){
    const esri='https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/';
    const staticStyle=style=>esri+style+'/static/tile/{z}/{y}/{x}?token='+encodeURIComponent(arcgisKey);
    return {
      imagery:arcgisKey?'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token='+encodeURIComponent(arcgisKey):'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      arcgisLabels:arcgisKey?staticStyle('arcgis/imagery/labels'):null,
      arcgisRoad:arcgisKey?staticStyle('arcgis/streets'):null,
      legacyLabels:'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      legacyRoad:'https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      cartoLabels:cartoKey?'https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png?api_key='+encodeURIComponent(cartoKey):null,
      osm:'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
    };
  }
  return {placeLabel,VERSION,DEFAULTS,normalizeSettings,normalizeCenter,normalizePin,normalizePins,goodCoordinates,dnc,propertyKey,locateExisting,mergePins,normalizePrivate,mergePrivate,makeBackup,readBackup,encryptBackup,decryptBackup,layerURLs};
});
