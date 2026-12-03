const fold=value=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export const searchDocuments=(items,query,title,detail)=>{
 const term=fold(query);
 return term?items.filter(item=>fold(title(item)+" "+detail(item)).includes(term)):items;
};
export function executionChecklist(rows){
 const done=rows.filter(row=>row.is_done===true).length;
 return {done,remaining:rows.length-done,total:rows.length,percent:rows.length?Math.round(done/rows.length*100):null};
}
export const sourceAvailability=result=>result.status==="fulfilled"&&Array.isArray(result.value.data)?"ready":result.reason?.response?.status===403?"restricted":"error";
