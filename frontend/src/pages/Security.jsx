import { LegalLayout } from "@/components/LegalLayout";
const sections=[
  {
    "title": "Arquitetura identificada",
    "paragraphs": [
      "O código da plataforma evidencia frontend React e integrações backend e de banco de dados associadas ao Supabase, além da publicação do frontend na Vercel. Fluxos de cobrança identificados utilizam Asaas.",
      "A mera utilização desses fornecedores não representa certificação da aplicação, garantia de ausência de falhas ou comprovação de configuração específica de infraestrutura."
    ]
  },
  {
    "title": "Isolamento por empresa",
    "paragraphs": [
      "O sistema emprega conceitos de organizações, perfis e permissões e estrutura de acesso por contexto empresarial. A arquitetura foi planejada para limitar o acesso de usuários aos recursos e registros autorizados.",
      "A efetividade dessa separação, incluindo regras de acesso a dados em todas as tabelas e funções, depende de auditorias, testes de autorização e gestão correta de configurações."
    ]
  },
  {
    "title": "Autenticação e autorização",
    "paragraphs": [
      "Existem rotas privadas, sessões autenticadas e verificações de autorização por papéis e módulos. A administração do cliente define acessos internos, enquanto a operadora deve manter os controles sob sua gestão.",
      "Evitar credenciais compartilhadas, adotar senhas fortes e revogar acessos desnecessários são práticas recomendadas."
    ]
  },
  {
    "title": "Transporte, armazenamento e criptografia",
    "paragraphs": [
      "A segurança dos dados depende de configurações concretas dos fornecedores e do código da aplicação. Não se afirma aqui um algoritmo, chave, padrão de criptografia ou proteção de backup sem evidência de configuração verificada.",
      "Revisões técnicas devem avaliar TLS, políticas de banco, gestão de segredos, isolamento e exposição de endpoints conforme o ambiente efetivo."
    ]
  },
  {
    "title": "Logs, auditoria e monitoramento",
    "paragraphs": [
      "Registros técnicos podem ser necessários para operação, suporte, análise de abuso e investigação de incidentes. Funcionalidades de auditoria no sistema não devem ser interpretadas como prova de trilha completa para todos os eventos.",
      "A disponibilidade, integridade e prazos de guarda de logs dependem das configurações aplicadas e precisam ser testados."
    ]
  },
  {
    "title": "Backups e continuidade",
    "paragraphs": [
      "O cliente deve possuir medidas próprias proporcionais para continuidade do negócio, inclusive conferência e exportação de informações relevantes quando disponíveis.",
      "Frequência, retenção, testes de restauração, RPO e RTO não são prometidos nesta página sem verificação e contratação específicas."
    ]
  },
  {
    "title": "Responsabilidade compartilhada",
    "paragraphs": [
      "A contratante administra informações que insere, perfis internos, integrações autorizadas e procedimentos operacionais. A ATR Studio e fornecedores respondem por suas respectivas atividades e obrigações contratuais e legais.",
      "A responsabilidade do cliente não afasta obrigações de segurança, privacidade, diligência ou reparação legalmente atribuíveis à ATR Studio."
    ]
  },
  {
    "title": "Incidentes e respostas",
    "paragraphs": [
      "Suspeitas de vazamento, conta comprometida ou acesso indevido devem ser relatadas prontamente pelo canal de atendimento informado na contratação, com descrição suficiente para investigação.",
      "A análise dos fatos orientará medidas de contenção, recuperação e comunicações legalmente aplicáveis aos controladores, titulares e autoridades."
    ]
  },
  {
    "title": "Tecnologias utilizadas",
    "paragraphs": [
      "React é usado na interface web; Supabase aparece na camada de serviços e dados; Vercel hospeda a publicação web; Asaas integra o processo de cobrança. A configuração e o escopo de cada tecnologia podem mudar por evolução técnica.",
      "Marcas e logotipos de terceiros pertencem a seus titulares e sua presença não implica endosso, certificação ou garantia conjunta."
    ]
  }
];
export default function Page(){return <LegalLayout eyebrow="ATR SaaS Pro · Transparência" title="Segurança da Informação e do Banco de Dados" description="Visão técnica e responsabilidades compartilhadas para proteção das contas e registros empresariais no ATR SaaS Pro." sections={sections} warning="Informações gerais sujeitas a revisão jurídica e à validação das configurações operacionais. Nenhuma disposição afasta direitos e responsabilidades legais obrigatórios."/>}
