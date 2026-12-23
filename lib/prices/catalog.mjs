import { randomUUID,createHash } from 'node:crypto';
import { PriceError } from './workbook.mjs';

const incoming=`SELECT * FROM jsonb_to_recordset($1::jsonb) AS i(code text,name text,unit text,"unitKey" text,barcode text,sale text,cost text,warning text)`;
const difference=`p.name IS DISTINCT FROM i.name OR u.unit IS DISTINCT FROM i.unit OR u.barcode IS DISTINCT FROM i.barcode OR u.sale IS DISTINCT FROM i.sale::numeric OR u.cost IS DISTINCT FROM i.cost::numeric OR (i.warning IS NOT NULL AND u.warning IS DISTINCT FROM i.warning)`;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function batchId(id){if(typeof id!=='string'||!uuid.test(id))throw new PriceError('ID impor tidak valid.');}

export async function catalogStatus(database){
 return (await database.query(`SELECT version,imported_at::text AS imported_at,source_backup,
 (SELECT count(*)::int FROM price_catalog_products) AS products,
 (SELECT count(*)::int FROM price_catalog_units) AS units
 FROM price_catalog_state WHERE id=1`)).rows[0];
}

export async function previewImport(database,owner,filename,bytes,parsed,mode='merge'){
 if(!['merge','replace'].includes(mode))throw new PriceError('Mode impor tidak valid.');
 if(parsed.errors.length)throw new PriceError('Perbaiki kesalahan file sebelum membuat pratinjau.');
 const id=randomUUID(),entries=parsed.entries.map(entry=>({...entry})),warnings=[...parsed.warnings];
 let payload=JSON.stringify(entries);
 return database.transaction(async tx=>{
  const state=(await tx.query('SELECT version FROM price_catalog_state WHERE id=1 FOR UPDATE')).rows[0];
  if(!state)throw new PriceError('Katalog belum siap. Jalankan migrasi database.',503);
  const retained=mode==='replace'?[]:(await tx.query(`WITH i AS (${incoming}) SELECT i.code,i."unitKey",u.warning FROM i
   JOIN price_catalog_units u ON u.product_code=i.code AND u.unit_key=i."unitKey"
   WHERE i.warning IS NULL AND u.warning IS NOT NULL`,[payload])).rows;
  const priorWarnings=new Map(retained.map(row=>[row.code+'\u0000'+row.unitKey,row.warning]));
  for(const entry of entries){
   const previous=priorWarnings.get(entry.code+'\u0000'+entry.unitKey);
   if(previous){entry.warning=previous;warnings.push({row:entry.row,message:'Peringatan satuan tersimpan tetap dipertahankan: '+previous});}
  }
  payload=JSON.stringify(entries);
  const collision=await tx.query(`WITH i AS (${incoming}), combined AS (
   SELECT code,barcode FROM i WHERE barcode IS NOT NULL
   UNION ALL SELECT u.product_code,u.barcode FROM price_catalog_units u
    WHERE $2::text='merge' AND u.barcode IS NOT NULL AND NOT EXISTS(SELECT 1 FROM i WHERE i.code=u.product_code AND i."unitKey"=u.unit_key)
  ) SELECT barcode FROM combined GROUP BY barcode HAVING count(DISTINCT code)>1 LIMIT 1`,[payload,mode]);
  if(collision.rows.length)throw new PriceError('Barcode bertabrakan dengan barang lain pada katalog tersimpan. Periksa file dan perbarui satuan terkait bersama-sama.');
  const comparison=mode==='replace'?difference.replace('(i.warning IS NOT NULL AND u.warning IS DISTINCT FROM i.warning)','u.warning IS DISTINCT FROM i.warning'):difference;
  const counts=(await tx.query(`WITH i AS (${incoming}) SELECT
   count(*) FILTER(WHERE u.product_code IS NULL)::int AS added,
   count(*) FILTER(WHERE u.product_code IS NOT NULL AND (${comparison}))::int AS changed,
   count(*) FILTER(WHERE u.product_code IS NOT NULL AND NOT (${comparison}))::int AS unchanged
   FROM i LEFT JOIN price_catalog_units u ON u.product_code=i.code AND u.unit_key=i."unitKey"
   LEFT JOIN price_catalog_products p ON p.code=i.code`,[payload])).rows[0];
  const removed=mode==='replace'?(await tx.query(`WITH i AS (${incoming}) SELECT count(*)::int AS count
   FROM price_catalog_units u WHERE NOT EXISTS(SELECT 1 FROM i WHERE i.code=u.product_code AND i."unitKey"=u.unit_key)`,[payload])).rows[0].count:0;
  const summary={mode,removed,...counts,total:entries.length,products:new Set(entries.map(r=>r.code)).size,
   warningCount:warnings.length,warnings:warnings.slice(0,100),excluded:parsed.excluded,
   sample:entries.slice(0,8),sourceBackup:parsed.sourceBackup,
   sheet:parsed.sheet,mapping:parsed.mapping};
  // Expire staging on use, and bound active previews per session. Applied metadata lasts 30 days.
  await tx.query("DELETE FROM price_import_batches WHERE expires_at<now() OR (applied_at IS NOT NULL AND applied_at<now()-interval '30 days')");
  await tx.query(`DELETE FROM price_import_batches WHERE id IN
   (SELECT id FROM price_import_batches WHERE owner=$1 AND applied_at IS NULL ORDER BY created_at DESC OFFSET 4)`,[owner]);
  const envelope=JSON.stringify({entries,sourceBackup:parsed.sourceBackup,mode});
  await tx.query(`INSERT INTO price_import_batches(id,owner,filename,digest,base_version,payload,summary)
   VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)`,[id,owner,filename.replace(/[\x00-\x1f/\\]/g,'_').slice(0,200),createHash('sha256').update(bytes).digest('hex'),state.version,envelope,JSON.stringify(summary)]);
  return {id,baseVersion:state.version,summary,appliedAt:null};
 });
}

export async function importStatus(database,owner,id){
 batchId(id);
 const batch=(await database.query(`SELECT id,base_version AS "baseVersion",summary,applied_at::text AS "appliedAt"
  FROM price_import_batches WHERE id=$1 AND owner=$2 AND expires_at>now()`,[id,owner])).rows[0];
 if(!batch)throw new PriceError('Pratinjau tidak ditemukan atau sudah kedaluwarsa. Unggah ulang file.',404);
 return batch;
}

export async function applyImport(database,owner,id){
 batchId(id);
 return database.transaction(async tx=>{
  const state=(await tx.query('SELECT version FROM price_catalog_state WHERE id=1 FOR UPDATE')).rows[0];
  const batch=(await tx.query(`SELECT * FROM price_import_batches WHERE id=$1 AND owner=$2 AND expires_at>now() FOR UPDATE`,[id,owner])).rows[0];
  if(!batch)throw new PriceError('Pratinjau tidak ditemukan atau kedaluwarsa. Unggah ulang file.',404);
  if(batch.applied_at)return {id,summary:batch.summary,appliedAt:new Date(batch.applied_at).toISOString()};
  if(batch.base_version!==state.version)throw new PriceError('Katalog berubah sejak pratinjau. Unggah ulang untuk meninjau perubahan terbaru.',409);
  const payload=JSON.stringify(batch.payload.entries);
  if(batch.payload.mode==='replace'){
   await tx.query('DELETE FROM price_catalog_units');
   await tx.query('DELETE FROM price_catalog_products');
  }
  // Set based updates, rather than one round trip per row, stay within the transaction timeout.
  await tx.query(`WITH i AS (${incoming}) INSERT INTO price_catalog_products(code,name)
   SELECT DISTINCT code,name FROM i ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name
   WHERE price_catalog_products.name IS DISTINCT FROM EXCLUDED.name`,[payload]);
  await tx.query(`WITH i AS (${incoming}) INSERT INTO price_catalog_units(product_code,unit_key,unit,barcode,sale,cost,warning)
   SELECT code,"unitKey",unit,barcode,sale::numeric,cost::numeric,warning FROM i
   ON CONFLICT(product_code,unit_key) DO UPDATE SET unit=EXCLUDED.unit,barcode=EXCLUDED.barcode,
    sale=EXCLUDED.sale,cost=EXCLUDED.cost,warning=COALESCE(EXCLUDED.warning,price_catalog_units.warning),updated_at=now()
   WHERE price_catalog_units.unit IS DISTINCT FROM EXCLUDED.unit OR price_catalog_units.barcode IS DISTINCT FROM EXCLUDED.barcode
    OR price_catalog_units.sale IS DISTINCT FROM EXCLUDED.sale OR price_catalog_units.cost IS DISTINCT FROM EXCLUDED.cost
    OR (EXCLUDED.warning IS NOT NULL AND price_catalog_units.warning IS DISTINCT FROM EXCLUDED.warning)`,[payload]);
  await tx.query('UPDATE price_catalog_state SET version=version+1,imported_at=now(),source_backup=$1 WHERE id=1',[batch.payload.sourceBackup]);
  const result=await tx.query(`UPDATE price_import_batches SET applied_at=now(),payload=NULL,expires_at=now()+interval '30 days'
   WHERE id=$1 RETURNING applied_at::text AS "appliedAt"`,[id]);
  return {id,summary:batch.summary,appliedAt:new Date(result.rows[0].appliedAt).toISOString()};
 });
}

const literal=value=>value.replace(/[\\%_]/g,ch=>'\\'+ch);
export async function searchCatalog(database,input,page=0){
 if(typeof input!=='string'||input.length>160||!Number.isInteger(page)||page<0||page>10000)throw new PriceError('Pencarian tidak valid.');
 const query=input.trim().replace(/\s+/g,' ');
 if(!query)return {products:[],hasMore:false};
 const words=query.split(' ').slice(0,12);
 const values=[query,literal(query)+'%',...words.map(w=>'%'+literal(w)+'%')];
 const names=words.map((_,i)=>`p.name ILIKE $${i+3} ESCAPE '\\'`).join(' AND ');
 values.push(page*30);const offset='$'+values.length;
 // Aggregate the complete matched product in one statement/snapshot, including barcode-less siblings.
 const result=await database.query(`WITH matched AS (
  SELECT p.code,p.name,CASE WHEN EXISTS(SELECT 1 FROM price_catalog_units u WHERE u.product_code=p.code AND u.barcode=$1) THEN 0
   WHEN p.code=$1 THEN 1 WHEN p.name ILIKE $2 ESCAPE '\\' THEN 2 ELSE 3 END AS rank
  FROM price_catalog_products p WHERE p.code=$1 OR (${names})
   OR EXISTS(SELECT 1 FROM price_catalog_units u WHERE u.product_code=p.code AND u.barcode=$1)
  ORDER BY rank,p.name,p.code LIMIT 31 OFFSET ${offset}
 ) SELECT m.code,m.name,jsonb_agg(jsonb_build_object('key',u.unit_key,'unit',u.unit,'barcode',u.barcode,
  'sale',u.sale::text,'warning',u.warning,'updatedAt',u.updated_at::text) ORDER BY u.unit_key) AS units
 FROM matched m JOIN price_catalog_units u ON u.product_code=m.code
 GROUP BY m.code,m.name,m.rank ORDER BY m.rank,m.name,m.code`,values);
 return {products:result.rows.slice(0,30),hasMore:result.rows.length>30};
}

export async function unitDetail(database,code,key){
 if(typeof code!=='string'||typeof key!=='string'||code.length>120||key.length>40)throw new PriceError('Barang/satuan tidak valid.');
 const row=(await database.query(`SELECT cost::text AS cost FROM price_catalog_units WHERE product_code=$1 AND unit_key=$2`,[code,key])).rows[0];
 if(!row)throw new PriceError('Satuan tidak ditemukan.',404);
 return row;
}

export async function recentImports(database,owner){
 return (await database.query(`SELECT id,filename,summary->'total' AS total,summary->'added' AS added,
  summary->'changed' AS changed,applied_at::text AS "appliedAt" FROM price_import_batches
  WHERE owner=$1 AND applied_at IS NOT NULL ORDER BY applied_at DESC LIMIT 5`,[owner])).rows;
}
