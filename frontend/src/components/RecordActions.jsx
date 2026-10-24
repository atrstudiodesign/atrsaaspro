import { FileDown, Pencil, Printer, Share2, Trash2, PauseCircle, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { printAtrDocument } from "@/lib/documents";

async function sharePayload(title, text) {
  const data={title,text,url:window.location.href};
  try {
    if (navigator.share) { await navigator.share(data); return; }
    await navigator.clipboard.writeText([title,text,window.location.href].filter(Boolean).join("\n"));
    toast.success("Dados copiados para compartilhar");
  } catch (error) {
    if (error?.name !== "AbortError") toast.error("Não foi possível compartilhar.");
  }
}

function Btn({title,onClick,danger=false,children,testId}) {
  return <button type="button" title={title} aria-label={title} data-testid={testId} onClick={onClick} className={`flex h-8 w-8 items-center justify-center rounded-md border ${danger?"border-destructive/30 text-destructive hover:bg-destructive/5":"border-border text-muted-foreground hover:border-primary/30 hover:text-primary"}`}>{children}</button>;
}

export default function RecordActions({title,text,onEdit,onDelete,onSuspend,onResume,suspended=false,document,testIdPrefix="record"}) {
  const runDocument=(autoPrint)=>{if(!document)return;try{printAtrDocument({...document,autoPrint});}catch(error){toast.error(error?.message||"Não foi possível abrir o documento timbrado.");}};
  const openPdf=()=>runDocument(false);
  const directPrint=()=>runDocument(true);
  return <div className="flex flex-wrap justify-end gap-1.5">
    {onEdit&&<Btn title="Alterar" onClick={onEdit} testId={`${testIdPrefix}-edit`}><Pencil size={13}/></Btn>}
    {onSuspend&&!suspended&&<Btn title="Suspender" onClick={onSuspend} testId={`${testIdPrefix}-suspend`}><PauseCircle size={13}/></Btn>}
    {onResume&&suspended&&<Btn title="Reativar" onClick={onResume} testId={`${testIdPrefix}-resume`}><PlayCircle size={13}/></Btn>}
    <Btn title="Compartilhar" onClick={()=>sharePayload(title,text)} testId={`${testIdPrefix}-share`}><Share2 size={13}/></Btn>
    {document&&<Btn title="Gerar PDF" onClick={openPdf} testId={`${testIdPrefix}-pdf`}><FileDown size={13}/></Btn>}
    {document&&<Btn title="Imprimir PDF" onClick={directPrint} testId={`${testIdPrefix}-print`}><Printer size={13}/></Btn>}
    {onDelete&&<Btn title="Excluir" onClick={onDelete} danger testId={`${testIdPrefix}-delete`}><Trash2 size={13}/></Btn>}
  </div>;
}
