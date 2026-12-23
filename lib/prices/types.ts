export interface PriceUnit {key:string;unit:string;barcode:string|null;sale:string;warning:string|null;updatedAt:string}
export interface PriceProduct {code:string;name:string;units:PriceUnit[]}
export interface CatalogStatus {version:number;imported_at:string|null;source_backup:string|null;products:number;units:number}
export interface ImportIssue {row:number;message:string}
export interface ImportSummary {
 mode?:'merge'|'replace';removed?:number;
 added:number;changed:number;unchanged:number;total:number;products:number;warningCount:number;
 warnings:ImportIssue[];excluded:number;sourceBackup:string|null;
 sample:{code:string;name:string;unit:string;barcode:string|null;sale:string;cost:string;warning:string|null}[];
}
export interface ImportBatch {id:string;summary:ImportSummary;appliedAt:string|null}
export interface WorkbookPreview {
 sheet:string;sheets:string[];headers:string[];headerRow:number;mapping:Record<string,number>;
 errors:ImportIssue[];errorCount:number;batch?:ImportBatch;
}

// Format exact decimal strings; never round source prices through a floating point number.
export function priceRupiah(value:string){
 const [integer,fraction='']=value.split('.');
 const decimals=fraction.replace(/0+$/,'');
 return 'Rp'+integer.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(decimals?','+decimals:'');
}
export const isZero=(value:string)=>/^0(?:\.0+)?$/.test(value);
export function priceDate(value:string|null){
 return value?new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(value))+' WIB':'Belum ada impor';
}
