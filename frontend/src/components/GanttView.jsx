import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { http } from "@/lib/api";

const DAY = 86400000;
const COL = 26; // px por dia
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const parse = (s) => new Date(`${s}T00:00:00Z`).getTime();

export default function GanttView() {
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const drag = useRef(null);

  const load = () => {
    http.get("/gantt").then(({ data }) => {
      setProjects(data.projects);
      setTasks(data.tasks);
    });
  };
  useEffect(load, []);

  const bars = useMemo(() => {
    const out = [];
    projects.forEach((p) => {
      const pStart = p.start_date || iso(Date.now());
      const pEnd = p.end_date || iso(parse(pStart) + 14 * DAY);
      out.push({ type: "project", id: p.id, label: p.name, sub: p.client, start: pStart, end: pEnd });
      tasks
        .filter((t) => t.project_id === p.id)
        .forEach((t) => {
          const start = t.start_date || pStart;
          const end = t.due_date || iso(parse(start) + 3 * DAY);
          out.push({ type: "task", id: t.id, label: t.title, sub: t.assignee, start, end, status: t.status });
        });
    });
    return out;
  }, [projects, tasks]);

  const range = useMemo(() => {
    if (bars.length === 0) return null;
    const starts = bars.map((b) => parse(b.start));
    const ends = bars.map((b) => parse(b.end));
    const min = Math.min(...starts) - 2 * DAY;
    const max = Math.max(...ends) + 2 * DAY;
    const days = Math.max(14, Math.round((max - min) / DAY));
    return { min, days };
  }, [bars]);

  const onMouseDown = (bar) => (e) => {
    e.preventDefault();
    drag.current = { bar, x: e.clientX, moved: 0 };
    const move = (ev) => {
      const dx = ev.clientX - drag.current.x;
      const days = Math.round(dx / COL);
      if (days !== drag.current.moved) {
        drag.current.moved = days;
        setShift(bar.id, days);
      }
    };
    const up = async () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      const d = drag.current;
      drag.current = null;
      if (!d.moved) return;
      const shifted = shiftDates(d.bar, d.moved);
      if (d.bar.type === "project") {
        await http.put(`/projects/${d.bar.id}`, { start_date: shifted.start, end_date: shifted.end });
      } else {
        await http.put(`/tasks/${d.bar.id}`, { start_date: shifted.start, due_date: shifted.end });
      }
      toast.success(`Prazo movido ${d.moved > 0 ? "+" : ""}${d.moved} dia(s)`);
      load();
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const shiftDates = (bar, days) => ({
    start: iso(parse(bar.start) + days * DAY),
    end: iso(parse(bar.end) + days * DAY),
  });

  // preview otimista durante o arraste
  const [preview, setPreview] = useState({});
  const setShift = (id, days) => setPreview((p) => ({ ...p, [id]: days }));
  useEffect(() => {
    if (!drag.current) setPreview({});
  }, [projects, tasks]);

  if (!range)
    return <p className="text-sm text-muted-foreground">Cadastre projetos com datas para ver o Gantt.</p>;

  const today = iso(Date.now());
  const todayLeft = ((parse(today) - range.min) / DAY) * COL;

  return (
    <div
      ref={(el) => {
        if (el && !el.dataset.scrolled) {
          el.dataset.scrolled = "1";
          el.scrollLeft = Math.max(0, todayLeft - 240);
        }
      }}
      className="overflow-x-auto rounded-lg border border-border bg-card"
      data-testid="gantt-view"
    >
      <div className="min-w-max">
        <div className="flex border-b border-border">
          <div className="sticky left-0 z-10 w-60 shrink-0 border-r border-border bg-card px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Atividade
          </div>
          <div className="flex">
            {Array.from({ length: range.days }).map((_, i) => {
              const d = new Date(range.min + i * DAY);
              const isToday = iso(d) === today;
              return (
                <div key={i} style={{ width: COL }}
                  className={`border-r border-border/40 py-3 text-center text-[10px] ${isToday ? "bg-accent font-bold text-accent-foreground" : "text-muted-foreground"}`}>
                  {d.getUTCDate()}
                </div>
              );
            })}
          </div>
        </div>

        {bars.map((b) => {
          const shift = (preview[b.id] || 0) * DAY;
          const left = ((parse(b.start) + shift - range.min) / DAY) * COL;
          const width = Math.max(COL, ((parse(b.end) - parse(b.start)) / DAY + 1) * COL);
          return (
            <div key={`${b.type}-${b.id}`} className="flex border-b border-border/50 last:border-0">
              <div className="sticky left-0 z-10 w-60 shrink-0 border-r border-border bg-card px-4 py-2.5">
                <p className={`truncate text-sm ${b.type === "project" ? "font-semibold" : "pl-3 font-normal"}`}>{b.label}</p>
                {b.sub && <p className="truncate pl-0 text-[11px] text-muted-foreground">{b.sub}</p>}
              </div>
              <div className="relative flex-1" style={{ width: range.days * COL, minHeight: 52 }}>
                <div
                  data-testid={`gantt-bar-${b.id}`}
                  onMouseDown={onMouseDown(b)}
                  style={{ left, width }}
                  className={`absolute top-3 h-7 cursor-grab select-none rounded-md px-2 text-[11px] leading-7 text-white active:cursor-grabbing ${
                    b.type === "project"
                      ? "bg-foreground"
                      : b.status === "done"
                      ? "bg-primary/50"
                      : "bg-primary"
                  }`}
                  title="Arraste para mudar o prazo"
                >
                  <span className="truncate">{b.label}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
        Arraste qualquer barra na horizontal para deslocar as datas do projeto ou da tarefa.
      </p>
    </div>
  );
}
