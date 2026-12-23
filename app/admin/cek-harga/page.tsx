import type { Metadata } from 'next';
import { connection } from 'next/server';
import { authenticated,configured } from '@/lib/admin/auth';
import { AdminHeader } from '../admin-header';
import { Login } from '../login';
import { PriceChecker } from './price-checker';
import '../admin.css';
import '@/components/ui/admin/admin-ui.css';
import './prices.css';

export const metadata:Metadata={title:'Cek Harga — Altomebay Admin',robots:{index:false,follow:false}};
export const runtime='nodejs';
export default async function PricePage(){
 await connection();const allowed=await authenticated();
 return <div className="admin-shell"><AdminHeader allowed={allowed} active="prices"/><main id="main-content" className="admin-main">{allowed?<PriceChecker/>:<Login configured={configured()}/>}</main></div>;
}
