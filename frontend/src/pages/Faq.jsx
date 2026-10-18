import { LegalLayout } from "@/components/LegalLayout";
const sections=[
  {
    "title": "O que é o ATR SaaS Pro?",
    "paragraphs": [
      "É uma plataforma web de gestão empresarial com recursos de CRM, propostas, projetos, tarefas, documentos, estoque, compras, financeiro e administração de equipes, conforme escopo e permissões contratados."
    ]
  },
  {
    "title": "Preciso instalar um programa?",
    "paragraphs": [
      "A interface é acessada via navegador compatível. Aplicativos instaláveis ou plataformas futuras só devem ser considerados disponíveis quando forem formalmente anunciados e homologados."
    ]
  },
  {
    "title": "Funciona no celular e tablet?",
    "paragraphs": [
      "A aplicação possui apresentação web responsiva. A adequação de tarefas e telas deve ser conferida no dispositivo e navegador utilizado."
    ]
  },
  {
    "title": "Como funcionam usuários e empresas?",
    "paragraphs": [
      "Perfis e permissões definem quais módulos um usuário pode visualizar ou operar. Administradores da contratante devem configurar e revisar os acessos de sua organização."
    ]
  },
  {
    "title": "Todos os módulos fazem parte do plano?",
    "paragraphs": [
      "Não necessariamente. Os recursos efetivamente disponíveis dependem do plano, configuração, status da assinatura e permissões do usuário."
    ]
  },
  {
    "title": "Posso solicitar personalização?",
    "paragraphs": [
      "Pedidos específicos demandam avaliação de escopo, viabilidade, prazo e proposta comercial. Não são automaticamente incluídos no serviço padrão."
    ]
  },
  {
    "title": "Como os pagamentos são processados?",
    "paragraphs": [
      "O código do projeto indica checkout e conciliação de cobrança por Asaas. Métodos e confirmação seguem a configuração vigente e os termos do provedor."
    ]
  },
  {
    "title": "A assinatura é renovada automaticamente?",
    "paragraphs": [
      "Depende das condições expressamente informadas durante a contratação. Esta página não substitui oferta, aceite nem contrato."
    ]
  },
  {
    "title": "O que ocorre em caso de atraso?",
    "paragraphs": [
      "A assinatura pode aparecer como pendente, com possíveis restrições proporcionais previstas nas condições aceitas, resguardados os direitos legais."
    ]
  },
  {
    "title": "Como solicitar cancelamento?",
    "paragraphs": [
      "Utilize os canais oficiais da contratação para receber a confirmação das consequências, valores eventualmente devidos e orientação de encerramento e dados."
    ]
  },
  {
    "title": "Quem é responsável pelos dados cadastrados?",
    "paragraphs": [
      "A empresa determina finalidades e legitimidade dos dados de seus processos. A ATR Studio responde por seus próprios tratamentos e por obrigações como fornecedora e eventual operadora; responsabilidades são compartilhadas conforme cada atividade."
    ]
  },
  {
    "title": "O banco de dados é seguro?",
    "paragraphs": [
      "A aplicação tem arquitetura com autenticação, perfis, contextos de organizações e Supabase nos serviços de dados. Nenhum sistema garante risco zero. Políticas de banco, backups e permissões exigem auditoria operacional contínua."
    ]
  },
  {
    "title": "Há criptografia e backup automático?",
    "paragraphs": [
      "A configuração específica desses controles não foi verificada integralmente para publicação de garantias, frequências ou algoritmos. Consulte os termos técnicos da contratação."
    ]
  },
  {
    "title": "Os dados ficam no Brasil?",
    "paragraphs": [
      "Isso depende da região e dos serviços efetivamente contratados e configurados. Pode haver processamento ou transferência internacional sujeito à LGPD."
    ]
  },
  {
    "title": "Quem vê minhas informações?",
    "paragraphs": [
      "O acesso deve ser restrito a usuários autorizados, administradores conforme suas atribuições e profissionais/serviços estritamente necessários à operação, suporte e obrigações legais. O controle depende também da configuração da sua empresa."
    ]
  },
  {
    "title": "Como exercer direitos da LGPD?",
    "paragraphs": [
      "Para dados de clientes e funcionários mantidos pela organização, procure inicialmente essa organização controladora. Para dados tratados diretamente pela ATR Studio, utilize o canal oficial informado na contratação."
    ]
  },
  {
    "title": "O sistema substitui contador ou advogado?",
    "paragraphs": [
      "Não. Relatórios, automações e indicadores são ferramentas de apoio e exigem conferência por responsáveis e profissionais habilitados sempre que necessário."
    ]
  },
  {
    "title": "O que faço se suspeitar de invasão?",
    "paragraphs": [
      "Altere credenciais, interrompa acessos suspeitos quando possível, preserve evidências e comunique imediatamente o atendimento contratado para análise e contenção."
    ]
  },
  {
    "title": "Posso exportar meus dados?",
    "paragraphs": [
      "Possibilidades e formatos dependem dos módulos, permissões e funcionalidades implementadas. Consulte o atendimento antes do encerramento ou necessidade de migração."
    ]
  },
  {
    "title": "Onde estão todos os termos?",
    "paragraphs": [
      "Consulte a Central de Políticas para acessar os Termos de Uso, Licença, Assinaturas, Privacidade e LGPD, Segurança e Aviso Legal."
    ]
  }
];
export default function Page(){return <LegalLayout eyebrow="ATR SaaS Pro · Central de Políticas" title="Perguntas Frequentes — FAQ" description="Respostas detalhadas sobre acesso, módulos, proteção de dados, pagamentos e responsabilidades." sections={sections} warning="Informações gerais sujeitas a revisão jurídica e validação das condições comerciais e técnicas efetivamente praticadas. Direitos legais irrenunciáveis são preservados."/>}
