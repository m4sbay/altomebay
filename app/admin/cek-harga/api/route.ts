import { adminSessionKey } from '@/lib/admin/auth';
import { db } from '@/lib/admin/db';
import { DatabaseError } from '@/lib/admin/postgres.mjs';
import { readWorkbook,parseCatalog,PriceError,MAX_FILE_BYTES } from '@/lib/prices/workbook.mjs';
import { catalogStatus,searchCatalog,unitDetail,previewImport,applyImport,importStatus,recentImports } from '@/lib/prices/catalog.mjs';
import { sameOrigin } from '@/lib/prices/request.mjs';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
function failure(error:unknown){
 if(error instanceof PriceError)return json({error:error.message},error.status);
 if(error instanceof DatabaseError)return json({error:error.message},503);
 console.error('[price-catalog] request failed');
 return json({error:'Permintaan belum dapat diproses. Coba lagi.'},500);
}
export async function GET(request:Request){
 try{
  const owner=await adminSessionKey();if(!owner)return json({error:'Sesi berakhir. Silakan masuk kembali.'},401);
  const params=new URL(request.url).searchParams;
  switch(params.get('mode')){
   case 'status':return json(await catalogStatus(db()));
   case 'detail':return json(await unitDetail(db(),params.get('code')??'',params.get('unit')??''));
   case 'batch':return json(await importStatus(db(),owner,params.get('id')??''));
   case 'history':return json(await recentImports(db(),owner));
   default:return json(await searchCatalog(db(),params.get('q')??'',Number(params.get('page')??0)));
  }
 }catch(error){return failure(error);}
}
async function boundedBody(request:Request){
 const limit=MAX_FILE_BYTES+64*1024;
 if(Number(request.headers.get('content-length'))>limit)throw new PriceError('File terlalu besar. Maksimal 3 MB.',413);
 const reader=request.body?.getReader();if(!reader)throw new PriceError('Isi permintaan kosong.');
 const parts:Uint8Array[]=[];let total=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();throw new PriceError('File terlalu besar. Maksimal 3 MB.',413);}parts.push(value);}
 }finally{reader.releaseLock();}
 const data=new Uint8Array(total);let offset=0;for(const part of parts){data.set(part,offset);offset+=part.length;}
 return data;
}
export async function POST(request:Request){
 try{
  if(!sameOrigin(request))return json({error:'Asal permintaan tidak valid. Muat ulang halaman.'},403);
  const owner=await adminSessionKey();if(!owner)return json({error:'Sesi berakhir. Silakan masuk kembali.'},401);
  const bytes=await boundedBody(request);
  if(new URL(request.url).searchParams.get('mode')==='apply'){
   if(bytes.length>1024)throw new PriceError('Permintaan tidak valid.');
   let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{throw new PriceError('Permintaan tidak valid.');}
   return json(await applyImport(db(),owner,body?.id));
  }
  let form;try{form=await new Response(bytes,{headers:{'Content-Type':request.headers.get('content-type')??''}}).formData();}catch{throw new PriceError('Unggahan tidak valid. Pilih ulang file .xlsx.');}
  const file=form.get('file');
  if(!(file instanceof File)||!file.name.toLowerCase().endsWith('.xlsx')||file.size>MAX_FILE_BYTES)throw new PriceError('Pilih file .xlsx maksimal 3 MB.');
  const sheet=form.get('sheet'),headerRow=form.get('headerRow'),importMode=form.get('importMode')??'merge';
  if(importMode!=='merge'&&importMode!=='replace')throw new PriceError('Mode impor tidak valid.');
  let mapping;try{mapping=form.get('mapping')?JSON.parse(String(form.get('mapping'))):undefined;}catch{throw new PriceError('Pemetaan kolom tidak valid.');}
  const fileBytes=new Uint8Array(await file.arrayBuffer());
  const parsed=parseCatalog(readWorkbook(fileBytes),{sheet:typeof sheet==='string'?sheet:undefined,headerRow:headerRow?Number(headerRow):1,mapping});
  const {entries,warnings,sourceBackup,excluded,...description}=parsed;
  if(parsed.errors.length)return json(description);
  const batch=await previewImport(db(),owner,file.name,fileBytes,{...description,entries,warnings,sourceBackup,excluded},importMode);
  return json({...description,batch});
 }catch(error){return failure(error);}
}
