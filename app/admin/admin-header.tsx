import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { logout } from './actions';

export function AdminHeader({allowed,active='dashboard'}:{allowed:boolean;active?:'dashboard'|'prices'}){
 return <header className="admin-header"><Link href="/" aria-label="Altomebay, kembali ke website"><span className="font-extrabold text-xl text-brand">altomebay<span className="text-ink">.</span></span></Link><span className="admin-badge">Admin</span><nav aria-label="Navigasi admin" className="admin-header-nav"><ThemeToggle/>{allowed&&<><Link href="/admin" aria-current={active==='dashboard'?'page':undefined}>Dashboard</Link><Link href="/admin/cek-harga" aria-current={active==='prices'?'page':undefined}>Cek Harga</Link><form action={logout}><Button variant="secondary" type="submit">Keluar</Button></form></>}</nav></header>;
}
