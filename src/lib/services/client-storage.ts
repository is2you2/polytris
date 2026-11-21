/** Desktop saves are independent of the embedded server's ephemeral port. */
export function clientStorage():Pick<Storage,'getItem'|'setItem'>|undefined{
 try{return (typeof window==='undefined'?undefined:window.polytrisDesktop?.storage)??(typeof localStorage==='undefined'?undefined:localStorage);}catch{return undefined;}
}
