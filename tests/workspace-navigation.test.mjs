import test from "node:test";
import assert from "node:assert/strict";
import {workspacePermissionAllows,workspaceSections,allowedSearchSources} from "../frontend/src/lib/workspace-navigation.mjs";
const member={role:"member",effective_permissions:{"projects.read":true}};
test("sidebar honors route permissions and demo eligibility",()=>{
 assert.equal(workspacePermissionAllows(member,"/app/projetos","projects.read"),true);
 assert.equal(workspacePermissionAllows(member,"/app/financeiro","finance.read"),false);
 assert.equal(workspacePermissionAllows(member,"/app/capacidade","tasks.read"),false);
 assert.equal(workspacePermissionAllows({...member,demo_active:true},"/app/agenda"),false);
 assert.equal(workspacePermissionAllows({...member,demo_active:true},"/app/projetos","projects.read"),true);
 assert.equal(workspacePermissionAllows({...member,role:"client",is_super_admin:true},"/app/super-admin"),false);
});
test("direct acquisition and command center are gated, Engajar and Caçador only on validated access",()=>{
 const args={user:{role:"owner",is_super_admin:true},agencyShell:true,ownAcquisition:true,hunterAllowed:false,engajarAllowed:false};
 let links=workspaceSections(args,{}).flatMap(g=>g.items);
 assert(links.some(i=>i.to==="/app#central-aquisicao"));
 assert(links.some(i=>i.to==="/app/super-admin#command-center"));
 assert(!links.some(i=>["engajar","cacador-leads"].includes(i.id)));
 links=workspaceSections({...args,hunterAllowed:true,engajarAllowed:true},{}).flatMap(g=>g.items);
 assert(links.some(i=>i.id==="engajar"));
 assert(links.some(i=>i.id==="cacador-leads"));
 assert.equal(workspaceSections({...args,user:{...args.user,role:"client"}},{}).length,0);
 assert.equal(workspaceSections({...args,user:member,ownAcquisition:false},{}).length,0);
});
test("search source plan never fetches forbidden endpoints",()=>{
 const plan=allowedSearchSources([{items:[{to:"/app/projetos"},{to:"/app#central-aquisicao"}]}]);
 assert.deepEqual(plan.map(x=>x.endpoint),["/projects"]);
 assert.deepEqual(allowedSearchSources([]),[]);
});
