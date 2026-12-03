import assert from "node:assert/strict";
import {test} from "node:test";
import {filterTasks,projectPortfolio} from "../frontend/src/features/work-views/model.js";
test("maintenance queue finds names without accents, linked projects, and only real late tasks",()=>{
 const date="2026-12-03";
 const tasks=[{id:1,status:"done",due_date:"2026-12-01",title:"Revisão"},{id:2,status:"todo",due_date:"2026-12-02",priority:"alta",title:"Publicação",project_id:"p"},{id:3,status:"todo",due_date:date,priority:"urgente",title:"Agenda"},{id:4,status:"doing",title:"Interno"}];
 const projects=[{id:"p",name:"Ótica"}];
 assert.deepEqual(filterTasks(tasks,projects,{today:date,urgency:"late"}).map(r=>r.id),[2]);
 assert.deepEqual(filterTasks(tasks,projects,{today:date,query:"otica"}).map(r=>r.id),[2]);
 assert.deepEqual(filterTasks(tasks,projects,{today:date,urgency:"high"}).map(r=>r.id),[2,3]);
});
test("portfolio sorts upcoming work before complete, without hiding undated projects",()=>{
 const list=[{id:1,status:"concluido",name:"Alfa",end_date:"2026-01-01"},{id:2,status:"execucao",name:"Beta"},{id:3,status:"planejamento",name:"Gama",end_date:"2026-12-20"}];
 assert.deepEqual(projectPortfolio(list).map(r=>r.id),[3,2,1]);
 assert.deepEqual(projectPortfolio(list,{stage:"execucao"}).map(r=>r.id),[2]);
 assert.deepEqual(projectPortfolio(list,{sort:"name"}).map(r=>r.id),[1,2,3]);
});
