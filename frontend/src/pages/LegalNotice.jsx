import { LegalLayout } from "@/components/LegalLayout";
const sections=[
  {
    "title": "Finalidade do sistema",
    "paragraphs": [
      "O ATR SaaS Pro é uma ferramenta de apoio à gestão. Relatórios e indicadores não substituem escrituração contábil oficial, parecer jurídico, auditoria independente, aconselhamento profissional nem cumprimento de obrigações regulamentares."
    ]
  },
  {
    "title": "Conferência de informações",
    "paragraphs": [
      "A empresa usuária deve revisar valores, estoques, permissões, cadastros, preços, tributos, contratos, comprovantes e lançamentos antes de decisões ou envio a terceiros. Cálculos e integrações exigem conferência humana proporcional ao risco."
    ]
  },
  {
    "title": "Conteúdo do cliente",
    "paragraphs": [
      "A contratante responde pela origem, legalidade, exatidão e direitos de uso das informações, imagens, documentos e contatos inseridos por seus usuários, na medida em que o fornecedor não tenha contribuído para eventuais irregularidades."
    ]
  },
  {
    "title": "Obrigações fiscais e setoriais",
    "paragraphs": [
      "Adoção da plataforma não representa, por si só, conformidade tributária, trabalhista, sanitária, profissional, consumerista ou financeira. A contratante deve consultar os responsáveis técnicos e cumprir as regras de sua atividade."
    ]
  },
  {
    "title": "Integrações de terceiros",
    "paragraphs": [
      "Ferramentas externas, meios de pagamento, mensagens, serviços de nuvem e redes podem alterar condições ou sofrer falhas. Cada fornecedor possui termos próprios e responsabilidades legais específicas."
    ]
  },
  {
    "title": "Disponibilidade e dados",
    "paragraphs": [
      "Não é prometido serviço sem interrupções nem ausência absoluta de risco. Manutenção e incidentes devem ser tratados diligentemente, inclusive quanto a deveres contratuais e legais de comunicação e reparação."
    ]
  },
  {
    "title": "Isenção dentro dos limites legais",
    "paragraphs": [
      "A ATR Studio não assume responsabilidade por decisões exclusivamente empresariais ou atos ilícitos da contratante que não lhe sejam imputáveis. A cláusula não exclui responsabilidade da fornecedora por falhas próprias, atos de seus prepostos ou obrigações irrenunciáveis."
    ]
  },
  {
    "title": "Marcas e propriedade intelectual",
    "paragraphs": [
      "Menções a Supabase, Vercel, Asaas, React e outras tecnologias têm natureza informativa. Suas marcas pertencem aos titulares; não se presume parceria comercial ou certificação decorrente da menção."
    ]
  },
  {
    "title": "Revisão e atualizações",
    "paragraphs": [
      "Informações e políticas poderão ser atualizadas com comunicação quando necessária, respeitando as condições vigentes e os direitos dos titulares e contratantes."
    ]
  }
];
export default function Page(){return <LegalLayout eyebrow="ATR SaaS Pro · Central de Políticas" title="Aviso Legal e Limites de Uso" description="Ressalvas importantes sobre decisões empresariais, conteúdo informado pelo cliente e uso responsável da plataforma." sections={sections} warning="Informações gerais sujeitas a revisão jurídica e validação das condições comerciais e técnicas efetivamente praticadas. Direitos legais irrenunciáveis são preservados."/>}
