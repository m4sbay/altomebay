export const endpoint='/admin/cek-harga/api';
export async function priceRequest<T>(query:string,options:RequestInit={}):Promise<T>{
 const response=await fetch(endpoint+query,{...options,cache:'no-store'});
 const result=await response.json();
 if(!response.ok)throw new Error(result.error||'Permintaan gagal. Coba lagi.');
 return result;
}
