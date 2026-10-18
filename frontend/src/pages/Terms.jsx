import { LegalLayout } from "@/components/LegalLayout";
const sections=[
  {
    "title": "Objeto e alcance",
    "paragraphs": [
      "O ATR SaaS Pro disponibiliza funcionalidades de gestão empresarial sob contratação e permissões aplicáveis. Estes termos não substituem proposta comercial, pedido, contrato específico, condições do plano nem regras legais obrigatórias.",
      "Ao criar contas e permitir o acesso de usuários, a empresa contratante deve comunicar regras internas de uso. Alterações materiais de condições exigem comunicação adequada e respeito aos direitos aplicáveis."
    ]
  },
  {
    "title": "Responsabilidades da empresa usuária",
    "paragraphs": [
      "A contratante responde pela veracidade, legalidade e atualização dos dados que cadastra; pela escolha de administradores, atribuição de permissões, conferência de lançamentos, registros fiscais, contratos, informações trabalhistas e decisões comerciais.",
      "Cabe à empresa definir procedimentos de conferência, conciliação e continuidade operacional adequados aos riscos de sua atividade. Relatórios e automações apoiam a gestão e não substituem análise humana, profissional contábil ou jurídico."
    ]
  },
  {
    "title": "Credenciais e usuários",
    "paragraphs": [
      "É necessário manter senhas e dispositivos protegidos, impedir compartilhamento indevido de acessos e revogar permissões quando pessoas deixam a equipe. Atividades efetuadas por contas autorizadas devem ser investigadas e corrigidas quando houver suspeita de uso indevido.",
      "O fornecedor permanece responsável pelos controles de segurança que lhe competem, não sendo a obrigação de cuidado do usuário uma exoneração geral."
    ]
  },
  {
    "title": "Condutas proibidas",
    "paragraphs": [
      "São proibidos acesso sem autorização, coleta indevida de dados pessoais, tentativas de explorar vulnerabilidades, distribuição de malware, violação de direitos de terceiros, envio ilícito de mensagens e atividades que afrontem a legislação.",
      "Poderão ser adotadas medidas proporcionais de contenção, bloqueio e suspensão diante de risco comprovado, observadas as regras de contratação e a legislação."
    ]
  },
  {
    "title": "Dependências técnicas e continuidade",
    "paragraphs": [
      "O serviço depende de redes, infraestrutura de hospedagem, banco de dados e integrações com fornecedores. Falhas externas, manutenção e eventos de força maior podem afetar a disponibilidade, sem afastar deveres legais de diligência e reparação quando aplicáveis.",
      "Não é garantida disponibilidade ininterrupta, ausência total de vulnerabilidades nem adequação automática a toda obrigação setorial específica."
    ]
  },
  {
    "title": "Limitação de responsabilidade dentro da lei",
    "paragraphs": [
      "A ATR Studio não responde pela legitimidade de decisões comerciais, tributárias e operacionais tomadas exclusivamente pela contratante, nem por dados incorretos fornecidos por ela, na medida em que não tenha concorrido para o dano.",
      "Nenhuma cláusula exclui responsabilidade por dolo, culpa quando legalmente aplicável, falhas imputáveis ao fornecedor, direitos do consumidor, obrigações de proteção de dados ou outros direitos irrenunciáveis."
    ]
  },
  {
    "title": "Assinaturas e encerramento",
    "paragraphs": [
      "Cobranças, renovação, suspensão, cancelamento e eventual exportação de dados seguem a política de assinaturas e as condições específicas apresentadas à contratante, sem contrariar a legislação.",
      "A empresa deve planejar a retirada de dados e solicitar informações sobre possibilidades de exportação antes do encerramento, pois formatos e prazos dependem do contrato e da capacidade técnica disponível."
    ]
  },
  {
    "title": "Lei e solução de conflitos",
    "paragraphs": [
      "Aplicam-se as leis brasileiras, inclusive LGPD, Marco Civil da Internet e Código de Defesa do Consumidor quando pertinentes. Eventuais disputas observarão os foros legalmente competentes, sem eleição abusiva de foro.",
      "O aceite eletrônico e registros de versão podem auxiliar a comprovar as condições exibidas, mas não substituem informações obrigatórias durante a contratação."
    ]
  }
];
export default function Page(){return <LegalLayout eyebrow="ATR SaaS Pro · Transparência" title="Termos de Uso" description="Condições gerais para acesso e utilização da plataforma ATR SaaS Pro." sections={sections} warning="Informações gerais sujeitas a revisão jurídica e à validação das configurações operacionais. Nenhuma disposição afasta direitos e responsabilidades legais obrigatórios."/>}
