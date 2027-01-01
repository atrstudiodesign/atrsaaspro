import { FileDown, Pencil, Printer, Share2, Trash2, PauseCircle, PlayCircle, MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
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
  const item=(label,icon,fn,id,danger=false)=> <DropdownMenuItem key={id} data-testid={`${testIdPrefix}-${id}`} onSelect={fn} className={danger?"text-destructive focus:text-destructive":""}>{icon}<span>{label}</span></DropdownMenuItem>;
  return <div className="musi-record-actions flex items-center justify-end gap-1.5">
    {onEdit&&<Btn title="Alterar" onClick={onEdit} testId={`${testIdPrefix}-edit`}><Pencil size={13}/></Btn>}
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild><button type="button" aria-label="Mais ações" title="Mais ações" data-testid={`${testIdPrefix}-more`} className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-primary"><MoreHorizontal size={15}/></button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-[80] min-w-[156px]">
        {onSuspend&&!suspended&&item("Suspender",<PauseCircle size={14}/>,onSuspend,"suspend")}
        {onResume&&suspended&&item("Reativar",<PlayCircle size={14}/>,onResume,"resume")}
        {item("Compartilhar",<Share2 size={14}/>,()=>sharePayload(title,text),"share")}
        {document&&item("Gerar PDF",<FileDown size={14}/>,openPdf,"pdf")}
        {document&&item("Imprimir PDF",<Printer size={14}/>,directPrint,"print")}
        {onDelete&&<><DropdownMenuSeparator/>{item("Excluir",<Trash2 size={14}/>,onDelete,"delete",true)}</>}
      </DropdownMenuContent>
    </DropdownMenu>
  </div>;
}
