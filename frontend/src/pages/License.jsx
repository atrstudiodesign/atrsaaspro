import { LegalLayout } from "@/components/LegalLayout";
const sections=[
  {
    "title": "Natureza da licença",
    "paragraphs": [
      "O acesso ao ATR SaaS Pro constitui licença limitada, não exclusiva, não transferível e condicionada ao contrato vigente, não implicando venda, cessão do código-fonte ou transferência de direitos de propriedade intelectual."
    ]
  },
  {
    "title": "Abrangência",
    "paragraphs": [
      "A licença abrange apenas usuários, organizações, módulos e recursos autorizados no plano contratado. A contratante deve impedir compartilhamento não autorizado de contas."
    ]
  },
  {
    "title": "Propriedade intelectual",
    "paragraphs": [
      "Software, marcas, elementos de interface e documentação permanecem com seus respectivos titulares. A titularidade de dados legítimos cadastrados pelo cliente não se transfere à ATR Studio por força da licença."
    ]
  },
  {
    "title": "Restrições",
    "paragraphs": [
      "Não são permitidos revenda ou sublicenciamento não autorizados, engenharia reversa além das hipóteses legalmente permitidas, cópia não licenciada, tentativas de contornar barreiras de acesso ou exploração ilícita."
    ]
  },
  {
    "title": "Atualizações e compatibilidade",
    "paragraphs": [
      "Podem ocorrer atualizações, correções de segurança e alterações de interface. Mudanças materiais de escopo ou condições comerciais exigem observância do contrato e dos direitos legais aplicáveis."
    ]
  },
  {
    "title": "Suspensão e término",
    "paragraphs": [
      "Violação grave, risco de segurança ou falta de pagamento podem ensejar medidas proporcionais previstas em contrato, com comunicação prévia quando cabível e preservação de direitos legais. O fim da licença não dispensa obrigações de tratamento de dados."
    ]
  },
  {
    "title": "Dados e responsabilidade",
    "paragraphs": [
      "O cliente mantém responsabilidade pelo conteúdo que cadastrar e pelas decisões de sua operação. A ATR Studio permanece responsável pelas obrigações que legalmente lhe cabem como fornecedora e, conforme o caso, agente de tratamento de dados."
    ]
  },
  {
    "title": "Direitos obrigatórios",
    "paragraphs": [
      "Nenhuma restrição contratual poderá afastar direitos irrenunciáveis, garantias legais, deveres de segurança ou responsabilidade em hipóteses nas quais sua exclusão seja vedada."
    ]
  }
];
export default function Page(){return <LegalLayout eyebrow="ATR SaaS Pro · Central de Políticas" title="Termos de Licença de Uso" description="Regras de concessão, limites e encerramento da licença de acesso ao software." sections={sections} warning="Informações gerais sujeitas a revisão jurídica e validação das condições comerciais e técnicas efetivamente praticadas. Direitos legais irrenunciáveis são preservados."/>}
