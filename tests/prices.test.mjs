import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync,strToU8 } from 'fflate';
import { readFileSync,existsSync } from 'node:fs';
import { testDatabase } from './helpers/postgres.mjs';
import { readWorkbook,parseCatalog,decimalValue,PriceError } from '../lib/prices/workbook.mjs';
import { previewImport,applyImport,searchCatalog,unitDetail,catalogStatus,importStatus } from '../lib/prices/catalog.mjs';
import { applyMigrations,checkSchema } from '../scripts/database/migrations.mjs';
import { sameOrigin } from '../lib/prices/request.mjs';

const headers=['KODE ITEM','NAMA BARANG','BARCODE','SATUAN','HARGA JUAL','HARGA MODAL'];
const cell=(value,type=typeof value==='number'?'n':'inlineStr')=>({value:String(value),type,formula:false});
const sheets=rows=>[{name:'DAFTAR HARGA',rows:[headers.map(v=>cell(v)),...rows.map(r=>r.map(v=>v===null?undefined:cell(v)))]}];
const sample=[['P1','Minyak Contoh 1 L','0012345','PCS',21999.985,20000],['P1','Minyak Contoh 1 L',null,'DUS',250000,220000],['P2','Gula 1 KG','009999','KG',0,0]];
test('upload origin matches HTTP authority behind Next and rejects missing, foreign and forwarded origins',()=>{
 const req=(origin,extra={})=>new Request('http://localhost:3102/admin/cek-harga/api',{headers:{host:'127.0.0.1:3102',...(origin?{origin}:{}),...extra}});
 assert.equal(sameOrigin(req('http://127.0.0.1:3102')),true);
 assert.equal(sameOrigin(req('https://untrusted.example')),false);
 assert.equal(sameOrigin(req('https://untrusted.example',{'x-forwarded-host':'untrusted.example'})),false);
 assert.equal(sameOrigin(req(null)),false);assert.equal(sameOrigin(req('null')),false);
});
function minimalXlsx(sheetXml,extra={}){
 return zipSync(Object.fromEntries(Object.entries({
  'xl/workbook.xml':'<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="DAFTAR HARGA" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml':sheetXml,...extra,
 }).map(([k,v])=>[k,strToU8(v)])));
}

test('Excel reader preserves raw decimal lexemes/leading zero text and rejects malformed, formula, duplicate and numeric-barcode inputs',()=>{
 const xml='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>KODE ITEM</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>00123</t></is></c><c r="E2"><v>39.99996</v></c></row></sheetData></worksheet>';
 const result=readWorkbook(minimalXlsx(xml));
 assert.equal(result[0].rows[1][0].value,'00123');assert.equal(decimalValue(result[0].rows[1][4]),'39.999960');
 assert.equal(decimalValue(cell('21.999,985')),'21999.985000');
 assert.throws(()=>decimalValue(cell('0.0000001','n')),PriceError);
 assert.throws(()=>readWorkbook(new Uint8Array([1,2,3])),/xlsx/);
 assert.throws(()=>readWorkbook(minimalXlsx('<!DOCTYPE x><worksheet/>')),/XML/);
 assert.throws(()=>readWorkbook(minimalXlsx(xml,{'xl/vbaProject.bin':'macro'})),/Macro/);
 assert.throws(()=>readWorkbook(minimalXlsx(xml.replace('r="A2"','r="XFD2"'))),/Alamat sel|kolom/);
 const good=parseCatalog(sheets(sample));assert.equal(good.errors.length,0);assert.equal(good.entries.length,3);
 assert.equal(good.entries[0].sale,'21999.985000');assert.equal(good.warnings.length,2);
 const duplicate=parseCatalog(sheets([...sample,sample[0]]));assert.match(duplicate.errors[0].message,/berulang/);
 const bad=sheets(sample);bad[0].rows[1][2]=cell(12345);assert.match(parseCatalog(bad).errors[0].message,/barcode sebagai teks/);
 const formula=sheets(sample);formula[0].rows[1][4].formula=true;assert.match(parseCatalog(formula).errors[0].message,/formula/);
});

test('bounded XLSX decompression rejects expanded archives and shared identifiers remain strings',()=>{
 const huge=minimalXlsx('<worksheet/>',{'xl/sharedStrings.xml':' '.repeat(25*1024*1024)});
 assert.throws(()=>readWorkbook(huge),/24 MB/);
 const file=minimalXlsx('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row></sheetData></worksheet>',{'xl/sharedStrings.xml':'<sst><si><t>000123</t></si></sst>'});
 assert.equal(readWorkbook(file)[0].rows[0][0].value,'000123');
});

test('catalog imports are atomic, session-owned, idempotent, preserve decimals and financial data, detect stale previews and barcode collisions',async()=>{
 const pg=await testDatabase();const d=pg.database;
 try{
  await d.query("INSERT INTO sessions VALUES('owner',9999999999999,'test'),('other',9999999999999,'test')");
  await d.query("INSERT INTO transactions VALUES('keep','income',100,'other_income','original','2026-11-11','now','now')");
  const parsed=parseCatalog(sheets(sample));
  const batch=await previewImport(d,'owner','test.xlsx',new Uint8Array([1]),parsed);
  assert.equal((await catalogStatus(d)).units,0,'preview never publishes');
  assert.equal(batch.summary.added,3);
  await assert.rejects(importStatus(d,'other',batch.id),/tidak ditemukan/);
  await assert.rejects(applyImport(d,'other',batch.id),/tidak ditemukan/);
  const stale=await previewImport(d,'owner','test.xlsx',new Uint8Array([1]),parsed);
  const first=await applyImport(d,'owner',batch.id);
  assert.equal(first.summary.added,3);assert.deepEqual(await applyImport(d,'owner',batch.id),first);
  await assert.rejects(applyImport(d,'owner',stale.id),/berubah sejak/);
  const result=await searchCatalog(d,'0012345');
  assert.equal(result.products.length,1);assert.equal(result.products[0].units.length,2);
  assert.ok(result.products[0].units.some(u=>u.unit==='DUS'&&u.barcode===null));
  assert.equal(result.products[0].units.find(u=>u.unit==='PCS').sale,'21999.985000');
  assert.ok(!('cost' in result.products[0].units[0]),'search never returns costs');
  assert.equal((await unitDetail(d,'P1','pcs')).cost,'20000.000000');
  assert.equal((await searchCatalog(d,'1 minyak')).products.length,1,'tokens can be reordered');
  assert.equal((await searchCatalog(d,'%')).products.length,0,'SQL wildcards treated as literal');
  const identical=await previewImport(d,'owner','again.xlsx',new Uint8Array([2]),parsed);
  assert.equal(identical.summary.unchanged,3);assert.equal(identical.summary.changed,0);
  await applyImport(d,'owner',identical.id);
  const one=parseCatalog(sheets([['P1','Minyak Contoh 1 L','0012345','PCS',23000,21000]]));
  const partial=await previewImport(d,'owner','partial.xlsx',new Uint8Array([3]),one);assert.equal(partial.summary.changed,1);
  await applyImport(d,'owner',partial.id);
  assert.equal((await catalogStatus(d)).units,3,'partial imports keep other units');
  const collision=parseCatalog(sheets([['P3','Lain','0012345','PCS',100,50]]));
  await assert.rejects(previewImport(d,'owner','bad.xlsx',new Uint8Array([4]),collision),/bertabrakan/);
  const rollbackData=parseCatalog(sheets([['P1','Minyak Contoh 1 L','0012345','PCS',24000,22000],['P4','Rollback baru',null,'PCS',500,400]]));
  const rollback=await previewImport(d,'owner','rollback.xlsx',new Uint8Array([5]),rollbackData);
  const broken={...d,transaction:work=>d.transaction(tx=>work({query:async(sql,values)=>{if(sql.startsWith('UPDATE price_catalog_state'))throw new PriceError('Injected failure');return tx.query(sql,values);}}))};
  const before=await catalogStatus(d);
  await assert.rejects(applyImport(broken,'owner',rollback.id),/Injected failure/);
  assert.deepEqual(await catalogStatus(d),before);
  assert.equal((await searchCatalog(d,'Rollback baru')).products.length,0,'new product insertion rolls back');
  assert.equal((await searchCatalog(d,'0012345')).products[0].units.find(u=>u.key==='pcs').sale,'23000.000000','earlier price updates roll back');
  assert.equal((await importStatus(d,'owner',rollback.id)).appliedAt,null);
  assert.equal((await d.query("SELECT amount,description FROM transactions WHERE id='keep'")).rows[0].amount,100);
  await d.query("UPDATE price_catalog_units SET warning='Konfirmasi satuan sumber' WHERE product_code='P1' AND unit_key='pcs'");
  const retainedWarning=await previewImport(d,'owner','no-notes.xlsx',new Uint8Array([6]),one);
  assert.equal(retainedWarning.summary.warningCount,1,'persisted warnings appear even without the supplemental sheet');
  assert.equal(retainedWarning.summary.sample[0].warning,'Konfirmasi satuan sumber');
  await applyImport(d,'owner',retainedWarning.id);
  assert.equal((await searchCatalog(d,'0012345')).products[0].units.find(u=>u.key==='pcs').warning,'Konfirmasi satuan sumber');
  await checkSchema(pg.raw);assert.equal((await applyMigrations(pg.raw)).applied,false);
 }finally{await pg.close();}
});

test('full replacement resolves stored barcode conflicts, removes absent units, resets warnings and rolls back safely',async()=>{
 const pg=await testDatabase();const d=pg.database;
 try{
  await d.query("INSERT INTO sessions VALUES('owner',9999999999999,'test')");
  await d.query("INSERT INTO transactions VALUES('keep','income',100,'other_income','original','2026-11-11','now','now')");
  const initial=await previewImport(d,'owner','old.xlsx',new Uint8Array([1]),parseCatalog(sheets(sample)));
  await applyImport(d,'owner',initial.id);
  await d.query("UPDATE price_catalog_units SET warning='Old source warning' WHERE product_code='P2'");
  const latest=parseCatalog(sheets([
   ['P3','Barang terbaru','0012345','PCS',25000,20000],
   ['P2','Gula 1 KG','009999','KG',12000,10000],
  ]));
  await assert.rejects(previewImport(d,'owner','new.xlsx',new Uint8Array([2]),latest),/bertabrakan/);
  await assert.rejects(previewImport(d,'owner','new.xlsx',new Uint8Array([2]),latest,'invalid'),/Mode impor/);
  const batch=await previewImport(d,'owner','new.xlsx',new Uint8Array([2]),latest,'replace');
  assert.equal(batch.summary.mode,'replace');assert.equal(batch.summary.removed,2);
  assert.equal(batch.summary.warningCount,0,'replacement does not inherit outdated warnings');
  assert.equal((await catalogStatus(d)).units,3,'preview preserves current catalog');
  const stale=await previewImport(d,'owner','new.xlsx',new Uint8Array([2]),latest,'replace');
  const broken={...d,transaction:work=>d.transaction(tx=>work({query:async(sql,values)=>{
   if(sql.startsWith('UPDATE price_catalog_state'))throw new PriceError('Injected replacement failure');
   return tx.query(sql,values);
  }}))};
  const before=await catalogStatus(d);
  await assert.rejects(applyImport(broken,'owner',batch.id),/Injected replacement failure/);
  assert.deepEqual(await catalogStatus(d),before);
  assert.equal((await searchCatalog(d,'0012345')).products[0].code,'P1','deleted rows restored on rollback');
  assert.equal((await searchCatalog(d,'Gula')).products[0].units[0].warning,'Old source warning');
  assert.equal((await importStatus(d,'owner',batch.id)).appliedAt,null);
  const result=await applyImport(d,'owner',batch.id);
  assert.deepEqual(await applyImport(d,'owner',batch.id),result,'replacement retries are idempotent');
  await assert.rejects(applyImport(d,'owner',stale.id),/berubah sejak/);
  assert.equal((await catalogStatus(d)).units,2);assert.equal((await catalogStatus(d)).products,2);
  assert.equal((await searchCatalog(d,'0012345')).products[0].code,'P3');
  assert.equal((await searchCatalog(d,'P1')).products.length,0);
  assert.equal((await searchCatalog(d,'Gula')).products[0].units[0].warning,null);
  assert.equal((await unitDetail(d,'P3','pcs')).cost,'20000.000000');
  assert.equal((await d.query("SELECT amount FROM transactions WHERE id='keep'")).rows[0].amount,100);
  const invalid=parseCatalog(sheets([['P3','A','001','PCS',100,90],['P4','B','001','PCS',100,90]]));
  assert.ok(invalid.errors.length);
  await assert.rejects(previewImport(d,'owner','invalid.xlsx',new Uint8Array([3]),invalid,'replace'),/Perbaiki kesalahan/);
 }finally{await pg.close();}
});

const source=process.env.PRICE_TEST_XLSX;
test('owner-supplied Excel: exact counts, source warnings, raw decimals and no duplicate keys',{skip:!source||!existsSync(source)},async()=>{
 const bytes=readFileSync(source);const parsed=parseCatalog(readWorkbook(bytes));
 assert.equal(parsed.entries.length,1791);assert.equal(new Set(parsed.entries.map(r=>r.code)).size,1314);
 assert.equal(parsed.errors.length,0);assert.equal(parsed.excluded,19);
 assert.equal(parsed.entries.filter(r=>r.warning).length,25);assert.equal(parsed.warnings.length,132);
 assert.equal(parsed.entries.filter(r=>!r.barcode).length,514);
 assert.equal(parsed.entries.filter(r=>r.barcode?.startsWith('0')).length,36);
 assert.equal(parsed.entries.find(r=>r.row===494).sale,'21999.985000');
 const pg=await testDatabase();
 try{
  await pg.database.query("INSERT INTO sessions VALUES('owner',9999999999999,'test')");
  const batch=await previewImport(pg.database,'owner','original.xlsx',bytes,parsed);
  await applyImport(pg.database,'owner',batch.id);
  const status=await catalogStatus(pg.database);assert.equal(status.products,1314);assert.equal(status.units,1791);
  const units=(await searchCatalog(pg.database,'9000000122')).products[0].units;
  assert.equal(units.length,2);assert.ok(units.some(u=>u.unit==='KG'&&u.barcode===null));
  assert.equal((await previewImport(pg.database,'owner','identical.xlsx',bytes,parsed)).summary.unchanged,1791);
 }finally{await pg.close();}
});
