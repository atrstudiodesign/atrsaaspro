import { Construction } from "lucide-react";

export default function EmBreve({ titulo }) {
  return (
    <div data-testid="em-breve" className="rise max-w-xl">
      <h1 className="font-display text-3xl font-bold tracking-tight">{titulo}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Este módulo faz parte do roadmap do ATR SAAS e será liberado nas próximas entregas, já conectado ao mesmo
        fluxo de dados de CRM, Projetos e Financeiro.
      </p>
      <div className="mt-6 flex items-center gap-3 rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
        <Construction size={18} className="text-primary" />
        Em desenvolvimento pela atrstudio
      </div>
    </div>
  );
}
