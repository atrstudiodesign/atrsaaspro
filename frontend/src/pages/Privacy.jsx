import { LegalLayout } from "@/components/LegalLayout";
const sections=[
  {
    "title": "Papéis na proteção de dados",
    "paragraphs": [
      "A empresa contratante normalmente define finalidade e meios essenciais dos dados inseridos nos seus processos, atuando como controladora; a ATR Studio pode atuar como operadora ao prestar o serviço. Para cadastro comercial, faturamento, segurança da própria plataforma e atendimento, poderá atuar como controladora independente conforme cada operação.",
      "Esses papéis dependem do tratamento concreto e devem constar do instrumento contratual ou documento de proteção de dados."
    ]
  },
  {
    "title": "Categorias de dados",
    "paragraphs": [
      "Podem existir informações cadastrais, contatos de clientes e colaboradores, propostas, documentos, movimentações de estoque, registros financeiros, permissões, logs técnicos, identificadores e dados necessários às integrações habilitadas.",
      "A contratante deve evitar coleta excessiva e verificar base legal antes de cadastrar dados sensíveis, inclusive dados de saúde, que demandam cuidados adicionais."
    ]
  },
  {
    "title": "Finalidades e bases legais",
    "paragraphs": [
      "Dados são tratados para autenticação, execução de serviços, funcionamento dos módulos, faturamento, segurança, suporte, observância de obrigações legais e exercício regular de direitos, conforme bases legais aplicáveis à finalidade.",
      "Não se presume consentimento para todo tratamento: consentimento é apenas uma das bases previstas na LGPD e exige condições específicas quando utilizado."
    ]
  },
  {
    "title": "Terceiros e fornecedores",
    "paragraphs": [
      "O projeto utiliza integração com Supabase para serviços de banco de dados e backend, Vercel para publicação da aplicação e Asaas em fluxos de cobrança. Outras integrações poderão ser ativadas conforme configurações da organização.",
      "Compartilhamentos necessários devem ser limitados à finalidade legítima e documentados; termos, localização, suboperadores e configurações de cada fornecedor precisam ser avaliados no contexto contratado."
    ]
  },
  {
    "title": "Transferência internacional",
    "paragraphs": [
      "A localização física do processamento e eventuais transferências internacionais dependem da infraestrutura e das configurações de serviços utilizados. Não há declaração nesta página de que todos os dados permaneçam no Brasil.",
      "Quando houver transferência internacional de dados pessoais, deverão ser observadas as hipóteses e garantias legais pertinentes."
    ]
  },
  {
    "title": "Segurança e segregação",
    "paragraphs": [
      "A arquitetura inclui autenticação, controles de acesso em aplicação e organização por contexto empresarial. A efetividade de políticas de isolamento e permissões necessita de testes e revisões contínuas.",
      "Não se garante risco zero. Incidentes serão avaliados conforme suas características, com comunicação aos envolvidos e à ANPD quando legalmente exigível."
    ]
  },
  {
    "title": "Direitos dos titulares",
    "paragraphs": [
      "Conforme a LGPD, titulares poderão exercer direitos de confirmação, acesso, correção, anonimização, bloqueio, eliminação, portabilidade quando regulamentada, informação sobre compartilhamentos e demais direitos aplicáveis.",
      "Pedidos referentes a informações controladas pela empresa contratante devem ser encaminhados prioritariamente à própria contratante; a ATR Studio cooperará conforme sua função e obrigações legais."
    ]
  },
  {
    "title": "Retenção e eliminação",
    "paragraphs": [
      "Os períodos de conservação variam segundo finalidade, relação contratual, segurança, obrigações legais e necessidade de defesa em processos. Não se promete eliminação instantânea de backups ou retenção única sem política operacional confirmada.",
      "No encerramento, tratamento, exportação e eliminação serão avaliados conforme contrato, obrigações de guarda, viabilidade técnica e direitos envolvidos."
    ]
  },
  {
    "title": "Cookies e registros",
    "paragraphs": [
      "A plataforma pode utilizar armazenamento de sessão, registros necessários para segurança e operação, além de recursos de medição habilitados. Cookies não essenciais deverão observar consentimento ou outra base legal pertinente, quando exigida.",
      "As tecnologias efetivamente implantadas devem ser detalhadas e revistas periodicamente para manter esta política atualizada."
    ]
  },
  {
    "title": "Canal de privacidade",
    "paragraphs": [
      "Solicitações devem ser encaminhadas pelos canais oficiais disponibilizados na contratação ou atendimento da ATR Studio. Os dados completos do controlador, encarregado quando aplicável e canal dedicado deverão ser inseridos após confirmação formal.",
      "A publicação desta política não substitui a identificação obrigatória dos agentes de tratamento nem a gestão de solicitações nos prazos legais."
    ]
  }
];
export default function Page(){return <LegalLayout eyebrow="ATR SaaS Pro · Transparência" title="Política de Privacidade e LGPD" description="Como dados pessoais podem ser tratados na operação, suporte e disponibilização do ATR SaaS Pro." sections={sections} warning="Informações gerais sujeitas a revisão jurídica e à validação das configurações operacionais. Nenhuma disposição afasta direitos e responsabilidades legais obrigatórios."/>}
