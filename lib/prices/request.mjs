// Next's internal request URL can use localhost behind its server adapter.
// Compare the browser Origin to the actual HTTP authority, never to a forwarded host.
export function sameOrigin(request){
 const origin=request.headers.get('origin'),host=request.headers.get('host');
 if(!origin||!host)return false;
 try{
  const expected=new URL(request.url).protocol+'//'+host;
  return new URL(origin).origin===expected&&origin===new URL(origin).origin;
 }catch{return false;}
}
