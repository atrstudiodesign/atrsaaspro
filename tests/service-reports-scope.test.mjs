import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import test from "node:test";

// Exercise the actual Edge handler with a fail-closed PostgREST mock.
// No live credentials, network, or client records are used.
const source = readFileSync(new URL("../supabase/functions/service-reports-api/index.ts", import.meta.url), "utf8");
const executable = stripTypeScriptTypes(source.replace(/^import .*;$/gm, ""));
const day = "2026-12-01";
const tenant = "tenant-a", client = "client-a", other = "client-b";
const row = (id, tenant_id, client_id, extra = {}) => ({
  id, tenant_id, client_id, name: "Same Name", client: "Same Name", client_name: "Same Name",
  title: id, subject: id, status: "completed", created_at: day, ...extra
});

function fixture({role = "admin", issue = false} = {}) {
  const tables = {
    profiles: [{id: "actor", tenant_id: tenant, active_tenant_id: tenant, role: "admin", is_super_admin: false}],
    tenant_memberships: [{tenant_id: tenant, user_id: "actor", is_active: true, role, permissions: {}}],
    clients: [row(client, tenant, client), row(other, tenant, other), row("foreign-client", "tenant-b", "foreign-client")],
    projects: [row("project-ok", tenant, client), row("project-other", tenant, other), row("project-unlinked", tenant, null), row("project-foreign", "tenant-b", client)],
    tasks: [
      row("task-ok", tenant, null, {project_id:"project-ok"}),
      row("task-other", tenant, null, {project_id:"project-other"}),
      row("task-unlinked", tenant, null, {project_id:"project-unlinked"}),
      row("task-foreign", "tenant-b", null, {project_id:"project-ok"})
    ],
    service_orders: [row("order-ok", tenant, client), row("order-other", tenant, other), row("order-unlinked", tenant, null), row("order-foreign", "tenant-b", client)],
    tickets: [row("ticket-ok", tenant, client), row("ticket-other", tenant, other), row("ticket-unlinked", tenant, null), row("ticket-foreign", "tenant-b", client)],
    service_reports: [{id:"new-report",tenant_id:tenant,client_id:client}]
  };
  const queries = [], calls = [];
  let handler;
  const db = {
    auth: {getUser: async () => ({data:{user:{id:"actor"}},error:null})},
    from(table) {
      let rows = [...(tables[table] ?? [])];
      const filters = [];
      queries.push({table,filters});
      const builder = {
        select() { return this; },
        eq(key,value) { filters.push([key,value]); rows = rows.filter(r=>r[key]===value); return this; },
        in(key,values) { filters.push([key,values]); rows = rows.filter(r=>values.includes(r[key])); return this; },
        order() { return this; },
        async maybeSingle() { return {data:rows[0]??null,error:null}; },
        then(resolve,reject) { return Promise.resolve(issue&&table==="projects"?{data:null,error:{message:"database error"}}:{data:rows,error:null}).then(resolve,reject); }
      };
      return builder;
    },
    rpc: async (name,args) => { calls.push({name,args}); return {data:"new-report",error:null}; }
  };
  runInNewContext(executable,{Deno:{env:{get:()=>""},serve:f=>{handler=f}},createClient:()=>db,URL,Response,console:{error(){}}});
  const generate = (client_id=client) => handler(new Request("https://example.test/service-reports-api/reports",{
    method:"POST",headers:{Authorization:"Bearer fixture","Content-Type":"application/json"},body:JSON.stringify({client_id,tenant_id:"tenant-b"})
  }));
  return {generate,queries,calls};
}

test("generation includes only exact tenant/client UUID links; matching and missing names do not grant inclusion", async () => {
  const f=fixture();
  const response=await f.generate();
  assert.equal(response.status,201);
  assert.equal(f.calls.length,1);
  const [{name,args}]=f.calls;
  assert.equal(name,"write_service_report_v1");
  assert.equal(args.p_tenant,tenant);
  assert.equal(args.p_payload.client_id,client);
  assert.deepEqual(Array.from(args.p_payload.entries, x=>x.source_id).sort(),["order-ok","project-ok","task-ok","ticket-ok"]);
  for (const table of ["projects","service_orders","tickets"]) {
    const q=f.queries.find(x=>x.table===table);
    assert.ok(q.filters.some(([k,v])=>k==="tenant_id"&&v===tenant));
    assert.ok(q.filters.some(([k,v])=>k==="client_id"&&v===client));
  }
});

test("foreign client is rejected before gathering sources or writing", async () => {
  const f=fixture();
  assert.equal((await f.generate("foreign-client")).status,404);
  assert.equal(f.calls.length,0);
  assert.ok(!f.queries.some(q=>q.table==="projects"));
});

test("client portal member cannot generate administrative reports", async () => {
  const f=fixture({role:"client"});
  assert.equal((await f.generate()).status,403);
  assert.equal(f.calls.length,0);
});

test("source query failure cannot create a partial report", async () => {
  const f=fixture({issue:true});
  assert.equal((await f.generate()).status,500);
  assert.equal(f.calls.length,0);
});
