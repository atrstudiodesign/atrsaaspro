import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { http } from "@/lib/api";

const DAY = 86400000;
const COL = 26;
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const parse = (s) => new Date(`${s}T00:00:00Z`).getTime();
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(parse(d));

export default function GanttView() {
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const drag = useRef(null);
  const [source,setSource]=useState("loading");


  const load = () => {
    setSource("loading");
    http.get("/gantt").then(({ data }) => {
      if(!Array.isArray(data?.projects)||!Array.isArray(data?.tasks))throw new Error("Formato da agenda indisponível");
      setProjects(data.projects);setTasks(data.tasks);setSource("ready");
    }).catch(()=>{setProjects([]);setTasks([]);setSource("error");});
  };
  useEffect(load, []);

  const bars = useMemo(() => {
    const out = [];
    projects.forEach((p) => {
      const pStart = p.start_date, pEnd = p.end_date;
      if(!validDate(pStart)||!validDate(pEnd)||pEnd<pStart)return;
      out.push({ type: "project", id: p.id, label: p.name, sub: p.client, start: pStart, end: pEnd });
      tasks
        .filter((t) => t.project_id === p.id)
        .forEach((t) => {
          const start=t.start_date,end=t.due_date;
          if(!validDate(start)||!validDate(end)||end<start)return;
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

  const shiftDates = (bar, days) => ({
    start: iso(parse(bar.start) + days * DAY),
    end: iso(parse(bar.end) + days * DAY),
  });

  const [preview, setPreview] = useState({});
  const setShift = (id, days) => setPreview((p) => ({ ...p, [id]: days }));

  const onPointerDown = (bar) => (event) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { bar, x: event.clientX, moved: 0, pointerId: event.pointerId };

    const move = (ev) => {
      if (!drag.current || ev.pointerId !== drag.current.pointerId) return;
      const dx = ev.clientX - drag.current.x;
      const days = Math.round(dx / COL);
      if (days !== drag.current.moved) {
        drag.current.moved = days;
        setShift(bar.id, days);
      }
    };

    const up = async (ev) => {
      if (!drag.current || ev.pointerId !== drag.current.pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const current = drag.current;
      drag.current = null;
      setPreview({});
      if (!current.moved) return;
      const shifted = shiftDates(current.bar, current.moved);
      try {
        if (current.bar.type === "project") {
          await http.put(`/projects/${current.bar.id}`, { start_date: shifted.start, end_date: shifted.end });
        } else {
          await http.put(`/tasks/${current.bar.id}`, { start_date: shifted.start, due_date: shifted.end });
        }
        toast.success(`Prazo movido ${current.moved > 0 ? "+" : ""}${current.moved} dia(s)`);
        load();
      } catch (_) {
        toast.error("Não foi possível alterar o prazo.");
        load();
      }
    };

    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  useEffect(() => {
    if (!drag.current) setPreview({});
  }, [projects, tasks]);

  if(source==="loading")return <p role="status" className="text-sm text-muted-foreground">Carregando cronograma…</p>;
  if(source==="error")return <p role="alert" className="text-sm text-muted-foreground">Cronograma indisponível. <button onClick={load} type="button" className="underline">Tentar novamente</button></p>;
  if (!range)
    return <p className="text-sm text-muted-foreground">Sem projetos com início e término confirmados. Use a lista para ver os projetos sem datas.</p>;

  const today = iso(Date.now());
  const todayLeft = ((parse(today) - range.min) / DAY) * COL;

  return (
    <div
      ref={(el) => {
        if (el && !el.dataset.scrolled) {
          el.dataset.scrolled = "1";
          el.scrollLeft = Math.max(0, todayLeft - 180);
        }
      }}
      className="max-w-full overflow-x-auto overscroll-x-contain rounded-lg border border-border bg-card"
      data-testid="gantt-view"
    >
      <div className="min-w-max">
        <div className="flex border-b border-border">
          <div className="sticky left-0 z-10 w-40 shrink-0 border-r border-border bg-card px-3 py-3 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:w-60 sm:px-4 sm:text-[11px]">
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
              <div className="sticky left-0 z-10 w-40 shrink-0 border-r border-border bg-card px-3 py-2.5 sm:w-60 sm:px-4">
                <p className={`truncate text-xs sm:text-sm ${b.type === "project" ? "font-semibold" : "pl-2 font-normal sm:pl-3"}`}>{b.label}</p>
                {b.sub && <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">{b.sub}</p>}
              </div>
              <div className="relative flex-1" style={{ width: range.days * COL, minHeight: 52 }}>
                <div
                  data-testid={`gantt-bar-${b.id}`}
                  onPointerDown={onPointerDown(b)}
                  style={{ left, width, touchAction: "none" }}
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
      <p className="border-t border-border px-3 py-3 text-[11px] text-muted-foreground sm:px-4 sm:text-xs">
        Arraste qualquer barra na horizontal para deslocar as datas. Funciona com mouse ou toque.
      </p>
    </div>
  );
}
