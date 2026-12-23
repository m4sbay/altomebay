import { unzipSync, strFromU8 } from 'fflate';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { DatabaseError } from '../admin/postgres.mjs';

export class PriceError extends DatabaseError {
 constructor(message, status=400){super(message);this.name='PriceError';this.status=status;}
}
export const MAX_FILE_BYTES=3*1024*1024;
const MAX_XML=24*1024*1024;
const array=value=>value===undefined?[]:Array.isArray(value)?value:[value];
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@',removeNSPrefix:true,parseTagValue:false,parseAttributeValue:false,trimValues:false,processEntities:true});
const text=node=>typeof node==='string'?node:node?.['#text']??'';
const rich=node=>node?.t!==undefined?text(node.t):array(node?.r).map(run=>text(run.t)).join('');
function xml(bytes){
 if(!bytes)throw new PriceError('Struktur Excel tidak lengkap. Ekspor ulang sebagai .xlsx.');
 const value=strFromU8(bytes);
 if(/<!DOCTYPE|<!ENTITY/i.test(value)||XMLValidator.validate(value)!==true)throw new PriceError('XML Excel tidak valid atau memuat deklarasi yang tidak didukung.');
 return parser.parse(value);
}

// Read only bounded OOXML data, preserving numeric lexemes and text identifiers.
export function readWorkbook(bytes){
 if(bytes.length>MAX_FILE_BYTES||bytes[0]!==0x50||bytes[1]!==0x4b)throw new PriceError('Gunakan file .xlsx yang valid, maksimal 3 MB.');
 let total=0,count=0;const names=new Set();let files;
 try{
  files=unzipSync(bytes,{filter:entry=>{
   if(++count>256||names.has(entry.name))throw new PriceError('Isi arsip Excel terlalu banyak atau berulang.');
   names.add(entry.name);
   total+=entry.originalSize;
   if(!Number.isSafeInteger(total)||total>MAX_XML)throw new PriceError('Ukuran isi Excel setelah dibuka melebihi 24 MB.');
   if(/vbaProject|externalLinks/i.test(entry.name))throw new PriceError('Macro dan tautan workbook eksternal tidak didukung.');
   return /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(entry.name);
  }});
 }catch(error){if(error instanceof PriceError)throw error;throw new PriceError('File Excel rusak, terenkripsi, atau tidak dapat dibaca.');}
 if(Object.values(files).reduce((sum,entry)=>sum+entry.length,0)>MAX_XML)throw new PriceError('Isi Excel terlalu besar.');
 const workbook=xml(files['xl/workbook.xml']);
 const rels=array(xml(files['xl/_rels/workbook.xml.rels']).Relationships?.Relationship);
 const strings=files['xl/sharedStrings.xml']?array(xml(files['xl/sharedStrings.xml']).sst?.si).map(rich):[];
 const sheets=array(workbook.workbook?.sheets?.sheet);
 if(!sheets.length||sheets.length>12)throw new PriceError('Excel harus memiliki 1–12 sheet.');
 const result=[];let cells=0;
 for(const sheet of sheets){
  const relation=rels.find(rel=>rel['@Id']===sheet['@id']);
  if(!relation||relation['@TargetMode']==='External')throw new PriceError('Relasi sheet Excel tidak didukung.');
  const target=relation['@Target'].replace(/^\//,'');
  const path=target.startsWith('xl/')?target:`xl/${target.replace(/^\.\//,'')}`;
  if(!/^xl\/worksheets\/[^/.][^/]*\.xml$/.test(path))throw new PriceError('Lokasi sheet Excel tidak didukung.');
  const root=xml(files[path]);const rows=[];
  for(const row of array(root.worksheet?.sheetData?.row)){
   const rowIndex=Number(row['@r'])-1;
   if(!Number.isInteger(rowIndex)||rowIndex<0||rowIndex>10020)throw new PriceError('Maksimal 10.000 baris data per sheet.');
   if(rows[rowIndex])throw new PriceError('Nomor baris Excel berulang.');
   rows[rowIndex]=[];
   for(const cell of array(row.c)){
    if(++cells>160000)throw new PriceError('Jumlah sel Excel melebihi batas.');
    const match=/^([A-Z]{1,2})(\d+)$/.exec(cell['@r']||'');
    if(!match||Number(match[2])!==rowIndex+1)throw new PriceError('Alamat sel Excel tidak valid.');
    const col=[...match[1]].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
    if(col>39)throw new PriceError('Maksimal 40 kolom per sheet.');
    if(rows[rowIndex][col]!==undefined)throw new PriceError('Alamat sel Excel berulang.');
    const type=cell['@t']||'n';
    let value=type==='s'?strings[Number(cell.v)]:type==='inlineStr'?rich(cell.is):text(cell.v);
    if(value===undefined||String(value).length>4000)throw new PriceError('Isi sel terlalu panjang atau indeks teks tidak valid.');
    value=String(value);
    rows[rowIndex][col]={value,type,formula:cell.f!==undefined};
   }
  }
  result.push({name:sheet['@name'],rows});
 }
 return result;
}

export const fields=['code','name','barcode','unit','sale','cost'];
const titles={code:'KODE ITEM',name:'NAMA BARANG',barcode:'BARCODE',unit:'SATUAN',sale:'HARGA JUAL',cost:'HARGA MODAL'};
export const unitKey=value=>value.trim().replace(/\s+/g,' ').toLocaleLowerCase('id-ID');
const clean=value=>value.trim().replace(/\s+/g,' ');

export function decimalValue(cell){
 const original=cell?.value?.trim()??'';
 let value=original;
 if(cell?.type!=='n'){
  // Text follows explicit Indonesian separators; numeric XML follows invariant OOXML.
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,6})?$/.test(value))throw new PriceError('Nominal teks harus mengikuti format Indonesia, misalnya 5.000 atau 5.000,25.');
  value=value.replaceAll('.','').replace(',','.');
 }
 if(!/^\d+(?:\.\d{1,6})?$/.test(value))throw new PriceError('Nominal harus nol/positif dengan maksimal 6 angka desimal; notasi eksponen tidak didukung.');
 const [integer,fraction='']=value.split('.');
 const whole=integer.replace(/^0+(?=\d)/,'');
 if(whole.length>18)throw new PriceError('Nominal melebihi batas yang didukung.');
 return `${whole}.${fraction.padEnd(6,'0')}`;
}

export function parseCatalog(sheets,options={}){
 const headerRow=Number(options.headerRow??1);
 if(!Number.isInteger(headerRow)||headerRow<1||headerRow>20)throw new PriceError('Baris judul harus 1–20.');
 const selected=sheets.find(s=>s.name===(options.sheet||'DAFTAR HARGA'))??(!options.sheet?sheets[0]:undefined);
 if(!selected)throw new PriceError('Sheet yang dipilih tidak ditemukan.');
 if(['INFORMASI','PERLU VERIFIKASI','HARGA BERTINGKAT'].includes(selected.name))throw new PriceError('Pilih sheet DAFTAR HARGA atau sheet harga utama, bukan sheet informasi/verifikasi/level.');
 const headers=Array.from({length:Math.min(40,selected.rows[headerRow-1]?.length??0)},(_,i)=>selected.rows[headerRow-1]?.[i]?.value??'');
 const mapping=Object.fromEntries(fields.map(field=>[field,options.mapping?.[field]??headers.findIndex(h=>clean(h).toUpperCase()===titles[field])]));
 const meta={sheet:selected.name,sheets:sheets.map(s=>s.name),headerRow,headers,mapping};
 const errors=[];const warnings=[];const entries=[];const names=new Map(),keys=new Set(),barcodes=new Map();
 if(fields.some(f=>!Number.isInteger(mapping[f])||mapping[f]<0||mapping[f]>=headers.length)||new Set(Object.values(mapping)).size!==fields.length){
  return {...meta,entries,errors:[{row:headerRow,message:'Petakan keenam kolom ke kolom sumber yang berbeda.'}],warnings,sourceBackup:null,excluded:0};
 }
 const verification=sheets.find(s=>s.name==='PERLU VERIFIKASI');const notes=new Map();
 for(const r of verification?.rows.slice(1)??[]){
  if(!r?.[0]?.value||!r?.[2]?.value)continue;
  notes.set(r[0].value+'\u0000'+unitKey(r[2].value),r[4]?.value?.slice(0,500)||'Perlu verifikasi satuan di iPOS.');
 }
 const info=sheets.find(s=>s.name==='INFORMASI');
 const sourceBackup=info?.rows.find(r=>r?.[0]?.value==='Tanggal dan waktu backup (metadata archive)')?.[1]?.value?.slice(0,200)??null;
 const seen=new Set();
 const data=selected.rows.slice(headerRow);
 if(data.length>10000)throw new PriceError('Maksimal 10.000 baris data.');
 for(const [index,r] of data.entries()){
  if(!r||!r.some(c=>c?.value?.trim()))continue;
  const row=index+headerRow+1;
  try{
   const cell=Object.fromEntries(fields.map(f=>[f,r[mapping[f]]]));
   if(Object.values(cell).some(c=>c?.formula))throw new PriceError('Ubah formula menjadi nilai tetap sebelum impor.');
   if(Object.values(cell).some(c=>c?.type==='e'||c?.type==='b'))throw new PriceError('Sel error/boolean tidak didukung.');
   const code=clean(cell.code?.value??''),name=clean(cell.name?.value??''),unit=clean(cell.unit?.value??'');
   if(!code||code.length>120||!name||name.length>300||!unit||unit.length>40)throw new PriceError('Kode item, nama, dan satuan wajib diisi (maksimal 120/300/40 karakter).');
   const barcode=cell.barcode?.value?.trim()||null;
   if(barcode&&(barcode.length>100||/[\s\x00-\x1f]/.test(barcode)))throw new PriceError('Barcode maksimal 100 karakter, tanpa spasi/kontrol.');
   if(barcode&&cell.barcode.type==='n')throw new PriceError('Simpan barcode sebagai teks Excel untuk menjaga nol awal dan seluruh digit.');
   const key=code+'\u0000'+unitKey(unit);
   if(keys.has(key))throw new PriceError('Kode item dan satuan berulang dalam file.');
   if(names.has(code)&&names.get(code)!==name)throw new PriceError('Nama berbeda untuk kode item induk yang sama.');
   if(barcode&&barcodes.has(barcode)&&barcodes.get(barcode)!==code)throw new PriceError('Barcode yang sama dipakai barang induk berbeda.');
   const sale=decimalValue(cell.sale),cost=decimalValue(cell.cost);
   const warning=notes.get(key)??null;
   entries.push({row,code,name,unit,unitKey:unitKey(unit),barcode,sale,cost,warning});
   keys.add(key);names.set(code,name);if(barcode)barcodes.set(barcode,code);seen.add(key);
   if(warning)warnings.push({row,message:'Perlu verifikasi satuan di iPOS: '+warning});
   if(sale==='0.000000')warnings.push({row,message:'Harga jual nol: ditampilkan sebagai harga belum ditetapkan.'});
   if(cost==='0.000000')warnings.push({row,message:'Modal nol pada sumber; tidak dianggap sebagai laba pasti.'});
  }catch(error){if(!(error instanceof PriceError))throw error;errors.push({row,message:error.message});}
 }
 if(!entries.length&&!errors.length)errors.push({row:headerRow,message:'Tidak ada data barang untuk diimpor.'});
 return {...meta,entries,errors:errors.slice(0,100),errorCount:errors.length,warnings,sourceBackup,excluded:[...notes.keys()].filter(k=>!seen.has(k)).length};
}
