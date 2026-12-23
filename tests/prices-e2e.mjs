// Opt-in: production build + dedicated test branch, never the application's database.
// node tests/prices-e2e.mjs <private-test-env.json> <owner-xlsx>
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {randomBytes,scryptSync} from 'node:crypto';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import nextEnv from '@next/env';
import {connectionTarget,createPostgresPool} from '../lib/admin/postgres.mjs';
import {verificationSnapshot} from '../scripts/database/verification.mjs';

nextEnv.loadEnvConfig(process.cwd(),true,{info(){},error(){}});
assert.ok(process.argv[2]&&process.argv[3],'Provide private test connection JSON and Excel fixture');
const env=JSON.parse(readFileSync(process.argv[2],'utf8'));
assert.notEqual(connectionTarget(env.DATABASE_URL),connectionTarget(process.env.DATABASE_URL),'Refuse application database');
assert.equal(connectionTarget(env.DATABASE_URL),connectionTarget(env.DATABASE_URL_UNPOOLED));
const password=randomBytes(32).toString('hex'),salt=randomBytes(16).toString('hex');
const hash=salt+':'+scryptSync(password,salt,64).toString('hex');
const serverEnv={...process.env,...env,NODE_ENV:'production',ADMIN_PASSWORD_HASH:hash};delete serverEnv.VERCEL;
const manifest=JSON.parse(readFileSync('.next/server/server-reference-manifest.json','utf8')).node;
const loginAction=Object.entries(manifest).find(([,entry])=>entry.exportedName==='login')?.[0];
assert.ok(loginAction);
const {encodeReply}=createRequire(import.meta.url)('next/dist/compiled/react-server-dom-webpack/client.node');
const base='http://127.0.0.1:3102',api=base+'/admin/cek-harga/api';
const fileBytes=readFileSync(process.argv[3]);let server,cookie='',browser;
const pool=createPostgresPool(env.DATABASE_URL_UNPOOLED);
function pass(message){console.log('PASS '+message);}
async function start(){
 let occupied=false;try{await fetch(base,{signal:AbortSignal.timeout(400)});occupied=true;}catch{}
 assert.equal(occupied,false,'Port 3102 must be unused');
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3102'],{env:serverEnv,stdio:['ignore','pipe','pipe']});
 let ready=false;server.stdout.on('data',chunk=>{if(String(chunk).includes('Ready in'))ready=true;});server.stderr.resume();
 for(let i=0;i<100;i++){if(ready)return;assert.equal(server.exitCode,null);await new Promise(r=>setTimeout(r,100));}throw Error('Server readiness timed out');
}
async function stop(){if(server?.exitCode===null){const done=once(server,'exit');server.kill('SIGTERM');await done;}server=undefined;}
async function get(query,authenticated=true){const r=await fetch(api+query,{headers:authenticated?{Cookie:cookie}:{}});return {status:r.status,body:await r.json()};}
async function upload(){const form=new FormData();form.set('file',new File([fileBytes],'fixture.xlsx'));const r=await fetch(api,{method:'POST',headers:{Cookie:cookie,Origin:base},body:form});const result=await r.json();assert.equal(r.status,200,result.error||'Excel upload failed');return result;}
async function apply(id,origin=base){const r=await fetch(api+'?mode=apply',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({id})});return {status:r.status,body:await r.json()};}
let before;
try{
 const client=await pool.connect();try{before=await verificationSnapshot(client,env.DATABASE_URL_UNPOOLED);}finally{client.release();}
 await start();assert.equal((await get('?mode=status',false)).status,401);
 assert.equal((await fetch(base+'/admin/cek-harga')).status,200);pass('anonymous API denied; page offers login');
 const form=new FormData();form.set('password',password);
 const login=await fetch(base+'/admin',{method:'POST',headers:{Origin:base,'Next-Action':loginAction},body:await encodeReply([null,form]),redirect:'manual'});
 cookie=login.headers.getSetCookie().find(v=>v.startsWith('altomebay_admin='))?.split(';')[0]??'';assert.ok(cookie);
 const staged=await upload();assert.equal(staged.errors.length,0);assert.equal(staged.batch.summary.total,1791);assert.equal(staged.batch.summary.excluded,19);
 assert.equal(staged.batch.summary.warningCount,132);pass('real Excel upload, preview and source warning counts over HTTP');
 assert.equal((await apply(staged.batch.id,'https://untrusted.example')).status,403);
 const [committed,retry]=await Promise.all([apply(staged.batch.id),apply(staged.batch.id)]);assert.equal(committed.status,200);assert.ok(committed.body.appliedAt);
 assert.deepEqual(retry,committed);pass('origin checks, atomic commit and concurrent idempotent HTTP retry');
 const status=(await get('?mode=status')).body;assert.equal(status.products,1314);assert.equal(status.units,1791);
 const match=(await get('?q=9000000122')).body.products[0];assert.equal(match.units.length,2);assert.ok(match.units.some(u=>u.unit==='KG'&&!u.barcode));
 const fractional=(await get('?q=8997213380123')).body.products[0].units.find(u=>u.barcode==='8997213380123');assert.equal(fractional.sale,'21999.985000');
 assert.equal('cost' in fractional,false);assert.ok((await get('?mode=detail&code=MKN-GRANDCO-1L&unit=bks')).body.cost);
 pass('barcode finds all units, exact decimal survives, cost kept out of search');
 const again=await upload();assert.equal(again.batch.summary.unchanged,1791);assert.equal(again.batch.summary.changed,0);
 const concurrent=await upload();
 const competing=await Promise.all([apply(again.batch.id),apply(concurrent.batch.id)]);
 assert.deepEqual(competing.map(r=>r.status).sort(),[200,409]);pass('competing previews serialize and reject outdated catalog versions');
 await stop();await start();assert.equal((await get('?mode=status')).body.units,1791);pass('identical upload and persistence after server restart');
 if(process.env.PRICE_PLAYWRIGHT_MODULE){
  const {chromium}=await import(process.env.PRICE_PLAYWRIGHT_MODULE);browser=await chromium.launch({headless:true,...(process.env.PRICE_BROWSER_CHANNEL?{channel:process.env.PRICE_BROWSER_CHANNEL}:{})});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.addCookies([{name:'altomebay_admin',value:cookie.split('=')[1],url:base,httpOnly:true,sameSite:'Strict'}]);
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/admin/cek-harga');await page.getByText('1.314 barang',{exact:true}).waitFor();
  await page.getByRole('link',{name:'Dashboard',exact:true}).waitFor({state:'visible'});
  await page.getByRole('link',{name:'Cek Harga',exact:true}).waitFor({state:'visible'});
  await page.getByLabel('Cari barcode, kode item, atau nama barang').fill('9000000122');
  await page.getByLabel('Cari barcode, kode item, atau nama barang').press('Enter');
  await page.getByText('Rp2.500',{exact:false}).waitFor();
  await page.getByRole('combobox',{name:'Satuan',exact:true}).click();await page.getByRole('option',{name:'KG',exact:true}).click();
  await page.getByText('Rp23.000',{exact:false}).waitFor();await page.getByRole('button',{name:'Lihat modal',exact:true}).click();
  await page.getByText('Rp16.000',{exact:true}).waitFor();pass('mobile browser scanner Enter, unit dropdown and modal detail');
  await page.getByRole('button',{name:'Impor Excel',exact:true}).click();await page.getByLabel('File Excel').setInputFiles(process.argv[3]);
  await page.getByRole('button',{name:'Buat pratinjau',exact:true}).click();await page.getByText('Tinjau sebelum menerapkan',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Terapkan Impor',exact:true}).isDisabled(),true);
  await page.getByText('132 peringatan sumber — tinjau',{exact:true}).waitFor();
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Terapkan Impor',exact:true}).click();
  await page.getByRole('heading',{name:'Impor berhasil',exact:true}).waitFor();pass('browser upload, mapping, warning review and apply');
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:900});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No horizontal overflow at '+width);
   if(process.env.PRICE_SCREENSHOT_DIR)await page.screenshot({path:process.env.PRICE_SCREENSHOT_DIR+'/price-'+width+'.png',fullPage:true});
  }
  await page.getByRole('button',{name:'Tutup dialog',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  if(process.env.PRICE_SCREENSHOT_DIR)await page.screenshot({path:process.env.PRICE_SCREENSHOT_DIR+'/price-search-mobile.png',fullPage:true});
  await page.getByRole('button',{name:'Mode gelap',exact:true}).click();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-theme-transition'));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  if(process.env.PRICE_SCREENSHOT_DIR)await page.screenshot({path:process.env.PRICE_SCREENSHOT_DIR+'/price-search-dark.png',fullPage:true});
  await page.getByRole('link',{name:'Dashboard',exact:true}).click();
  await page.getByRole('link',{name:'Cek Harga',exact:true}).waitFor({state:'visible'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.getByRole('link',{name:'Cek Harga',exact:true}).click();
  await page.getByLabel('Cari barcode, kode item, atau nama barang').fill('9000000067');await page.getByLabel('Cari barcode, kode item, atau nama barang').press('Enter');
  await page.getByText('Harga belum ditetapkan — konfirmasi',{exact:true}).waitFor();
  assert.equal(errors.length,0);pass('responsive layouts, mobile dashboard navigation, dark theme, zero-price message and no browser exceptions');
  await context.close();
 }
 const client2=await pool.connect();try{const after=await verificationSnapshot(client2,env.DATABASE_URL_UNPOOLED);assert.deepEqual(after,before,'Financial snapshot must remain identical');}finally{client2.release();}
 pass('financial data unchanged; all writes isolated to test branch');
}catch(error){console.error('Price E2E failed:',error instanceof assert.AssertionError?error.message:String(error?.message||'unknown error'));process.exitCode=1;}
finally{await browser?.close();await stop();await pool.end();}
