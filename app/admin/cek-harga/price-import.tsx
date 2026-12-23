'use client';
import { useEffect,useState } from 'react';
import { Button } from '@/components/ui/Button';
import { AppInput } from '@/components/ui/admin/controls';
import { AppSelect } from '@/components/ui/admin/select';
import { priceDate,priceRupiah,type ImportBatch,type WorkbookPreview } from '@/lib/prices/types';
import { priceRequest } from './client-api';

const fields=[['code','Kode item'],['name','Nama barang'],['barcode','Barcode'],['unit','Satuan'],['sale','Harga jual'],['cost','Harga modal']];
interface HistoryItem {id:string;filename:string;total:number;added:number;changed:number;appliedAt:string}
export function PriceImport({onApplied}:{onApplied:()=>void}){
 const [importMode,setImportMode]=useState('merge');
 const [file,setFile]=useState<File|null>(null),[sheet,setSheet]=useState(''),[headerRow,setHeaderRow]=useState('1');
 const [mapping,setMapping]=useState<Record<string,number>>({}),[preview,setPreview]=useState<WorkbookPreview|null>(null);
 const [batch,setBatch]=useState<ImportBatch|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [historyLoading,setHistoryLoading]=useState(false);
 const [reviewed,setReviewed]=useState(false),[history,setHistory]=useState<HistoryItem[]>([]),[historyError,setHistoryError]=useState('');
 async function loadHistory(){setHistoryLoading(true);try{const result=await priceRequest<HistoryItem[]>('?mode=history');setHistory(result);setHistoryError('');}catch{setHistoryError('Riwayat impor belum dapat dimuat. Coba muat ulang riwayat.');}finally{setHistoryLoading(false);}}
 useEffect(()=>{
  const abort=new AbortController();
  void priceRequest<HistoryItem[]>('?mode=history',{signal:abort.signal}).then(result=>setHistory(result)).catch(()=>{if(!abort.signal.aborted)setHistoryError('Riwayat impor belum dapat dimuat. Coba muat ulang riwayat.');});
  return()=>abort.abort();
 },[]);
 function invalidate(){setBatch(null);setReviewed(false);setError('');}
 async function upload(){
  if(!file)return;
  invalidate();setBusy(true);setPreview(null);
  try{
   const form=new FormData();form.set('file',file);form.set('importMode',importMode);if(sheet)form.set('sheet',sheet);form.set('headerRow',headerRow);
   if(Object.keys(mapping).length)form.set('mapping',JSON.stringify(mapping));
   const result=await priceRequest<WorkbookPreview>('',{method:'POST',body:form});
   setPreview(result);setSheet(result.sheet);setMapping(result.mapping);setBatch(result.batch??null);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function checkStatus(){
  if(!batch)return;setBusy(true);setError('');
  try{const result=await priceRequest<ImportBatch>('?mode=batch&id='+encodeURIComponent(batch.id));setBatch(result);if(result.appliedAt){onApplied();void loadHistory();}}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function apply(){
  if(!batch||!reviewed)return;setBusy(true);setError('');
  try{
   const result=await priceRequest<ImportBatch>('?mode=apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:batch.id})});
   setBatch(result);onApplied();void loadHistory();
  }catch(e){setError((e as Error).message+' Jika koneksi terputus, periksa status impor sebelum mencoba lagi.');}finally{setBusy(false);}
 }
 return <section className="price-import">
  <p className="text-ink-soft mt-2">Unggah file harga terbaru. Pilih Ganti seluruh katalog untuk menjadikan file lengkap sebagai katalog cadangan terbaru.</p><p className="price-meta">Format .xlsx, maksimal 3 MB / 10.000 baris. Harga acuan dari DAFTAR HARGA; harga level pelanggan tidak diimpor.</p>
  <form onSubmit={event=>{event.preventDefault();void upload();}} className="admin-form">
   <label htmlFor="price-import-mode">Cara impor<AppSelect id="price-import-mode" value={importMode} disabled={busy} options={[{value:'merge',label:'Tambah / perbarui'},{value:'replace',label:'Ganti seluruh katalog'}]} onValueChange={value=>{setImportMode(value);invalidate();}}/></label>
   {importMode==='replace'&&<p className="admin-notice">Gunakan file katalog lengkap. Barang dan satuan yang tidak ada di sheet harga utama akan dihapus dari katalog Cek Harga setelah impor diterapkan.</p>}
   <label htmlFor="price-file">File Excel<AppInput id="price-file" type="file" accept=".xlsx" required disabled={busy} onChange={event=>{setFile(event.target.files?.[0]??null);setPreview(null);setSheet('');setMapping({});invalidate();}}/></label>
   <div className="price-import-options">{preview&&<label htmlFor="price-sheet">Sheet harga<AppSelect id="price-sheet" value={sheet} disabled={busy} options={preview.sheets.filter(s=>!['INFORMASI','PERLU VERIFIKASI','HARGA BERTINGKAT'].includes(s)).map(s=>({value:s,label:s}))} onValueChange={value=>{setSheet(value);setMapping({});invalidate();}}/></label>}<label htmlFor="price-header">Baris judul<AppInput id="price-header" type="number" min={1} max={20} value={headerRow} disabled={busy} onChange={event=>{setHeaderRow(event.target.value);setMapping({});invalidate();}}/></label></div>
   {preview&&<fieldset className="price-mapping"><legend>Pemetaan kolom</legend>{fields.map(([key,label])=><label key={key} htmlFor={'price-map-'+key}>{label}<AppSelect id={'price-map-'+key} value={mapping[key]>=0?String(mapping[key]):''} disabled={busy} placeholder="Pilih kolom sumber" options={preview.headers.map((h,i)=>({value:String(i),label:`${i+1}. ${h||'(tanpa judul)'}`}))} onValueChange={value=>{setMapping(previous=>({...previous,[key]:Number(value)}));invalidate();}}/></label>)}</fieldset>}
   <div><Button type="submit" disabled={busy||!file}>{busy?'Memproses…':preview?'Buat pratinjau ulang':'Buat pratinjau'}</Button></div>
  </form>
  {error&&<p role="alert" className="admin-notice mt-5">{error}</p>}
  {preview?.errors.length? <div role="alert" className="price-import-review"><h3 className="font-bold">Perbaiki file atau pemetaan kolom</h3><p>{preview.errorCount||preview.errors.length} kesalahan; katalog belum diubah.</p><ul>{preview.errors.map((issue,i)=><li key={i}>Baris {issue.row}: {issue.message}</li>)}</ul></div>:null}
  {batch&&<div className="price-import-review">
   <h3 className="text-lg font-bold">{batch.appliedAt?'Impor berhasil':'Tinjau sebelum menerapkan'}</h3><p>{batch.summary.total.toLocaleString('id-ID')} baris · {batch.summary.products.toLocaleString('id-ID')} barang · {batch.summary.added} baru · {batch.summary.changed} berubah · {batch.summary.unchanged} tetap</p>
   <p className="price-meta">Backup sumber: {batch.summary.sourceBackup||'Tidak dicantumkan; waktu unggah bukan tanggal harga sumber.'}</p>
   <p className="price-meta">{batch.summary.mode==='replace'?`Ganti seluruh katalog: ${batch.summary.removed??0} satuan lama yang tidak ada dalam file akan dihapus. Katalog akan berisi hanya ${batch.summary.total} baris dari file ini.`:'Tambah/perbarui: barang dan satuan yang tidak ada dalam file tetap disimpan.'}</p>
   {batch.summary.excluded>0&&<p className="admin-notice">{batch.summary.excluded} kombinasi pada sheet PERLU VERIFIKASI tidak ditambahkan ke katalog utama.</p>}
   <div className="price-preview-scroll" tabIndex={0} role="region" aria-label="Contoh baris impor"><table className="price-preview-table"><thead><tr><th>Barang / kode</th><th>Satuan</th><th>Barcode</th><th>Harga jual</th><th>Modal</th></tr></thead><tbody>{batch.summary.sample.map((row,i)=><tr key={i}><td>{row.name}<span className="price-code">{row.code}</span></td><td>{row.unit}</td><td>{row.barcode||'—'}</td><td>{priceRupiah(row.sale)}</td><td>{priceRupiah(row.cost)}</td></tr>)}</tbody></table></div>
   {batch.summary.warningCount>0&&<details><summary>{batch.summary.warningCount} peringatan sumber — tinjau</summary><ul className="price-warning-list">{batch.summary.warnings.map((issue,i)=><li key={i}>Baris {issue.row}: {issue.message}</li>)}</ul>{batch.summary.warningCount>100&&<p>Ditampilkan 100 peringatan pertama.</p>}</details>}
   {batch.appliedAt?<p role="status" className="admin-notice">Katalog diperbarui {priceDate(batch.appliedAt)}.</p>:<><label className="price-review-check"><input type="checkbox" checked={reviewed} disabled={busy} onChange={event=>setReviewed(event.target.checked)}/><span>{batch.summary.mode==='replace'?'Saya sudah meninjau file lengkap dan setuju mengganti seluruh katalog Cek Harga, termasuk menghapus barang/satuan yang tidak ada dalam file.':'Saya sudah meninjau perubahan dan peringatan sumber.'}</span></label><div className="price-import-actions"><Button type="button" disabled={busy||!reviewed} onClick={()=>void apply()}>{batch.summary.mode==='replace'?'Ganti katalog dengan file ini':'Terapkan Impor'}</Button><Button variant="secondary" type="button" disabled={busy} onClick={()=>void checkStatus()}>Periksa status impor</Button><Button variant="secondary" type="button" disabled={busy} onClick={()=>{setBatch(null);setReviewed(false);}}>Batal</Button></div></>}
  </div>}
  {(history.length>0||historyError)&&<div className="price-import-history"><h3 className="font-bold">Impor terakhir pada sesi ini</h3>{historyError?<><p role="alert">{historyError}</p><Button variant="secondary" disabled={historyLoading} onClick={()=>void loadHistory()}>{historyLoading?'Memuat riwayat…':'Muat ulang riwayat'}</Button></>:<ul>{history.map(item=><li key={item.id}><span>{item.filename}</span><span>{item.total} baris · {item.changed} berubah · {priceDate(item.appliedAt)}</span></li>)}</ul>}</div>}
 </section>;
}
