const label = value => String(value ?? "").trim();
const estimates = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
export const isClosedTask = task => ["done","concluido","completed"].includes(label(task.status).toLowerCase());

export function capacityByAssignee(tasks, today) {
  const groups = new Map();
  for (const t of tasks) {
    const name = label(t.assignee);
    const row = groups.get(name) || {name, tasks:[], open:[], late:0, hours:0, projects:new Set()};
    row.tasks.push(t);
    if (!isClosedTask(t)) {
      row.open.push(t);
      row.hours += estimates(t.hours);
      if (t.due_date && t.due_date < today) row.late++;
      if (t.project_id) row.projects.add(t.project_id);
    }
    groups.set(name,row);
  }
  return [...groups.values()].sort((a,b)=>b.hours-a.hours||b.late-a.late||a.name.localeCompare(b.name,"pt-BR"));
}

export function activeAssigneeNames(members) {
  const occurrences = new Map();
  for (const member of members) {
    if (member?.is_active !== true || member.role === "client") continue;
    const name = label(member.profiles?.name ?? member.name);
    if (name) occurrences.set(name,(occurrences.get(name)||0)+1);
  }
  return [...occurrences.keys()].filter(name=>occurrences.get(name)===1).sort((a,b)=>a.localeCompare(b,"pt-BR"));
}

export const mayAssign = user => user?.role !== "client" && (user?.is_super_admin===true || user?.effective_permissions?.["tasks.write"]===true);
export const assignmentPatch = (task, next) => label(task?.assignee) !== label(next) ? {assignee:label(next)} : null;
