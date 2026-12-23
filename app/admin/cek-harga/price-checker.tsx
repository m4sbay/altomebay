'use client';
import { useCallback,useEffect,useId,useRef,useState } from 'react';
import Link from 'next/link';
import { Search,Barcode,Upload,RefreshCw,PackageSearch } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AppIconButton,AppInput } from '@/components/ui/admin/controls';
import { AppDialog } from '@/components/ui/admin/dialog';
import { AppSelect } from '@/components/ui/admin/select';
import { priceDate,priceRupiah,isZero,type CatalogStatus,type PriceProduct } from '@/lib/prices/types';
import { priceRequest } from './client-api';
import { PriceImport } from './price-import';

function ProductCard({product,query}:{product:PriceProduct;query:string}){
 const matches=product.units.filter(u=>u.barcode===query);
 const [selected,setSelected]=useState(matches.length===1?matches[0].key:product.units.length===1?product.units[0].key:'');
 const [costs,setCosts]=useState<Record<string,string>>({});
 const [detail,setDetail]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const id=useId();const unit=product.units.find(u=>u.key===selected);
 async function showDetail(){
  if(!unit)return;
  setDetail(true);if(costs[unit.key]!==undefined)return;
  setBusy(true);setError('');
  try{
   const result=await priceRequest<{cost:string}>('?mode=detail&'+new URLSearchParams({code:product.code,unit:unit.key}));
   setCosts(previous=>({...previous,[unit.key]:result.cost}));
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <article className="admin-panel price-card">
  <div><p className="price-code">{product.code}</p><h2>{product.name}</h2></div>
  <label htmlFor={id}>Satuan<AppSelect id={id} placeholder="Pilih satuan untuk melihat harga" value={selected} onValueChange={value=>{setSelected(value);setDetail(false);setError('');}} options={product.units.map(u=>({value:u.key,label:u.unit+(u.barcode===query?' · barcode cocok':'')}))}/></label>
  {unit?<><p className={'price-value'+(isZero(unit.sale)?' price-unset':'')}>{isZero(unit.sale)?'Harga belum ditetapkan — konfirmasi':priceRupiah(unit.sale)}{!isZero(unit.sale)&&<span> / {unit.unit}</span>}</p>
   <p className="price-code">Barcode: {unit.barcode||'Tidak tersedia'}</p>
   {unit.warning&&<p className="admin-notice">Perlu verifikasi satuan di iPOS. <span className="price-source-note">{unit.warning}</span></p>}
   <p className="price-meta">Satuan diperbarui {priceDate(unit.updatedAt)}</p>
   <Button variant="secondary" type="button" disabled={busy} onClick={()=>detail?setDetail(false):void showDetail()}>{busy?'Memuat modal…':detail?'Tutup detail modal':'Lihat modal'}</Button>
   {detail&&costs[selected]!==undefined&&<div className="price-cost"><p>Modal / {unit.unit}: <strong>{priceRupiah(costs[selected])}</strong></p>{isZero(costs[selected])&&<p>Modal pada sumber bernilai nol; perlu diperiksa.</p>}</div>}
   {detail&&error&&<p role="alert">{error} <button type="button" className="price-text-action" onClick={()=>void showDetail()}>Coba lagi</button></p>}
  </>:<p className="price-meta">Pilih salah satu dari {product.units.length} satuan. Harga mengikuti satuan yang dipilih.</p>}
 </article>;
}

export function PriceChecker(){
 const [status,setStatus]=useState<CatalogStatus|null>(null),[statusError,setStatusError]=useState('');
 const [input,setInput]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(0);
 const [products,setProducts]=useState<PriceProduct[]>([]),[hasMore,setHasMore]=useState(false);
 const [loading,setLoading]=useState(false),[searched,setSearched]=useState(false),[error,setError]=useState('');
 const [importOpen,setImportOpen]=useState(false);
 const inputRef=useRef<HTMLInputElement>(null),serial=useRef(0),controller=useRef<AbortController|null>(null);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const loadStatus=useCallback(async()=>{
  try{const result=await priceRequest<CatalogStatus>('?mode=status');setStatus(result);setStatusError('');}catch(e){setStatusError((e as Error).message);}
 },[]);
 useEffect(()=>{
  const abort=new AbortController();
  void priceRequest<CatalogStatus>('?mode=status',{signal:abort.signal}).then(result=>setStatus(result)).catch(e=>{if(!abort.signal.aborted)setStatusError(e.message);});
  return()=>{abort.abort();controller.current?.abort();};
 },[]);
 const search=useCallback(async(value:string,nextPage=0)=>{
  controller.current?.abort();const abort=new AbortController();controller.current=abort;
  const version=++serial.current;const clean=value.trim().replace(/\s+/g,' ');
  if(!clean)return;
  setLoading(true);setError('');setProducts([]);setSearched(false);
  try{
   const result=await priceRequest<{products:PriceProduct[];hasMore:boolean}>('?'+new URLSearchParams({q:clean,page:String(nextPage)}),{signal:abort.signal});
   if(serial.current!==version)return;
   setProducts(result.products);setHasMore(result.hasMore);setQuery(clean);setPage(nextPage);setSearched(true);
  }catch(e){if(serial.current===version&&!abort.signal.aborted)setError((e as Error).message);}
  finally{if(serial.current===version)setLoading(false);}
 },[]);
 useEffect(()=>{
  if(input.trim().length>=2)timer.current=setTimeout(()=>void search(input),300);
  return()=>{if(timer.current)clearTimeout(timer.current);};
 },[input,search]);
 function change(value:string){
  ++serial.current;controller.current?.abort();setInput(value);setProducts([]);setError('');setSearched(false);setLoading(false);
 }
 function submit(){if(timer.current)clearTimeout(timer.current);void search(input);inputRef.current?.focus();}
 return <>
  <div className="admin-heading"><div><p className="text-brand text-sm font-semibold">Katalog cadangan toko</p><h1 className="text-3xl font-bold mt-2">Cek Harga</h1><p className="text-ink-soft mt-2">Cari barang, pilih satuan, lalu lihat harga jualnya.</p></div><Button variant="secondary" type="button" onClick={()=>setImportOpen(true)}><Upload size={18} aria-hidden="true"/>Impor Excel</Button></div>
  <section className="price-status" aria-label="Status katalog"><div>{status?<><strong>{status.products.toLocaleString('id-ID')} barang</strong><span> · {status.units.toLocaleString('id-ID')} satuan</span><p>Impor terakhir: {priceDate(status.imported_at)}</p>{status.source_backup&&<p>Backup sumber: {status.source_backup}</p>}</>:<p>{statusError||'Memuat status katalog…'}</p>}</div><AppIconButton label="Muat ulang status katalog" onClick={()=>void loadStatus()}><RefreshCw size={16} aria-hidden="true"/></AppIconButton></section>
  {status&&statusError&&<p role="alert" className="admin-notice">{statusError}</p>}
  {importOpen&&<AppDialog wide title="Impor daftar harga" onClose={()=>setImportOpen(false)}><PriceImport onApplied={()=>{void loadStatus();if(input.trim())void search(input);}}/></AppDialog>}
  <section className="admin-panel price-search-panel" aria-label="Pencarian harga">
   <form onSubmit={event=>{event.preventDefault();submit();}}><label htmlFor="price-search">Cari barcode, kode item, atau nama barang</label><div className="price-search-controls"><AppInput id="price-search" ref={inputRef} value={input} maxLength={160} onChange={event=>change(event.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Misalnya: minyak 1 l atau barcode"/><Button type="submit" disabled={!input.trim()}><Search size={18} aria-hidden="true"/>Cari</Button><Button variant="secondary" type="button" onClick={()=>{change('');inputRef.current?.focus();}}>Hapus</Button></div></form>
   <p className="price-meta price-scanner-note"><Barcode size={18} aria-hidden="true"/>Scanner Bluetooth: arahkan fokus ke kolom pencarian, lalu scan. Enter mencari langsung.</p>
  </section>
  <div aria-live="polite" role="status" className="price-results-status">{loading?'Mencari harga…':searched?`${products.length} barang pada halaman ${page+1}.`:''}</div>
  {error&&<div role="alert" className="admin-notice">{error} <Button variant="secondary" type="button" onClick={submit}>Coba lagi</Button> <Link href="/admin">Buka login admin</Link></div>}
  {!loading&&!error&&products.length===0&&<div className="admin-panel admin-empty"><PackageSearch size={32} className="text-ink-soft" aria-hidden="true"/><h2 className="text-xl font-bold">{searched?'Barang tidak ditemukan':status?.units===0?'Katalog belum diimpor':'Siap mencari harga'}</h2><p className="text-ink-soft">{searched?'Periksa barcode atau gunakan kata lain pada nama barang.':status?.units===0?'Gunakan Impor Excel untuk menambahkan daftar harga pertama.':'Ketik minimal dua karakter atau masukkan barcode lalu tekan Enter.'}</p></div>}
  <div className="price-grid">{products.map(product=><ProductCard key={query+'|'+product.code} product={product} query={query}/>)}</div>
  {searched&&(page>0||hasMore)&&<nav aria-label="Halaman hasil harga" className="price-pagination"><Button variant="secondary" disabled={loading||page===0} onClick={()=>void search(query,page-1)}>Sebelumnya</Button><span>Halaman {page+1}</span><Button variant="secondary" disabled={loading||!hasMore} onClick={()=>void search(query,page+1)}>Berikutnya</Button></nav>}
 </>;
}
