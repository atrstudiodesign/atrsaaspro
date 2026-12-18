export function scopedRows(response,tenantId){
 if(!tenantId||!Array.isArray(response)||response.some(row=>!row||row.tenant_id!==tenantId))return null;
 return response;
}

export function granted(status,response,tenantId){
 return status===200&&!!tenantId&&response?.allowed===true&&response.tenant_id===tenantId;
}
