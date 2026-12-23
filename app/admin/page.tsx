import { connection } from "next/server";
import type { Metadata } from "next";
import { authenticated, configured } from "@/lib/admin/auth";
import { todayJakarta, presetPeriod, validatePeriod } from "@/lib/cashflow";
import { Dashboard } from "./dashboard";
import { AdminHeader } from "./admin-header";
import { Login } from "./login";
import "./admin.css";
import "@/components/ui/admin/admin-ui.css";
export const metadata: Metadata = {title:"Ringkasan Keuangan — Altomebay Admin",robots:{index:false,follow:false}};
export const runtime = "nodejs";
export default async function AdminPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 await connection();
 const allowed = await authenticated();
 const today=todayJakarta();let period=presetPeriod("month",today);let error="";
 if(allowed){const query=await searchParams;if(query.start!==undefined || query.end!==undefined){try{period=validatePeriod(query.start,query.end);}catch(e){error=(e as Error).message+" Menampilkan Bulan Ini.";}}}
 return <div className="admin-shell"><AdminHeader allowed={allowed}/><main id="main-content" className="admin-main">{allowed ? <Dashboard today={today} initialPeriod={period} initialError={error}/> : <Login configured={configured()}/>}</main></div>;
}
