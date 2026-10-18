import { LegalLayout } from "@/components/LegalLayout";
const sections=[
  {
    "title": "Adesão e contratação",
    "paragraphs": [
      "Valores, período de cobrança, funcionalidades, limites de usuários, eventuais franquias, implantação e condições promocionais são os apresentados no momento da contratação ou instrumento específico. Esta página não estabelece preços, multas ou prazos novos."
    ]
  },
  {
    "title": "Gateway de pagamento",
    "paragraphs": [
      "O módulo de planos e cobrança utiliza integração com Asaas para checkout e conciliação de pagamentos. Pagamentos, métodos e confirmação estão sujeitos à disponibilidade e regras do provedor."
    ]
  },
  {
    "title": "Ativação",
    "paragraphs": [
      "A liberação de recursos pode depender da confirmação do pagamento e do provisionamento do plano e permissões. Atrasos de compensação poderão ocorrer segundo método escolhido e serviços envolvidos."
    ]
  },
  {
    "title": "Renovação",
    "paragraphs": [
      "A recorrência e o prazo são os contratados e devem constar de forma clara antes da compra. Não se presume renovação automática, cobrança proporcional ou período mínimo sem informação comercial específica."
    ]
  },
  {
    "title": "Inadimplência",
    "paragraphs": [
      "Na falta de pagamento, o status de assinatura poderá ficar pendente e o acesso poderá sofrer restrições previstas nas condições aceitas. Não se aplicam juros, multas, protestos ou medidas extraordinárias sem base contratual e legal."
    ]
  },
  {
    "title": "Cancelamento",
    "paragraphs": [
      "O cliente poderá solicitar cancelamento por meio do canal previsto na contratação e deverá receber orientação sobre efeitos financeiros, data de encerramento e acesso aos dados. Direito de arrependimento e regras protetivas serão observados quando aplicáveis."
    ]
  },
  {
    "title": "Reembolso e contestação",
    "paragraphs": [
      "Eventuais estornos, cobranças indevidas e contestações serão analisados à luz da legislação e das condições expressamente pactuadas; não existe declaração de reembolso automático universal."
    ]
  },
  {
    "title": "Mudança de plano",
    "paragraphs": [
      "Upgrades, downgrades e personalizações dependem de oferta, elegibilidade, confirmação de escopo e condições aceitas. Nenhum recurso adicional é presumidamente incluído."
    ]
  },
  {
    "title": "Término e informações",
    "paragraphs": [
      "Antes do encerramento, recomenda-se verificar possibilidades de exportação de dados e obrigações de retenção. O tratamento após término seguirá a LGPD e condições contratuais pertinentes."
    ]
  },
  {
    "title": "Comprovantes e suporte",
    "paragraphs": [
      "Cobranças e recibos podem ser consultados nos meios fornecidos no checkout e nos canais oficiais. O cliente deve verificar a identificação do beneficiário antes de concluir transações."
    ]
  }
];
export default function Page(){return <LegalLayout eyebrow="ATR SaaS Pro · Central de Políticas" title="Política de Assinaturas e Cobranças" description="Informações gerais de contratação, plano, faturamento, renovação e encerramento." sections={sections} warning="Informações gerais sujeitas a revisão jurídica e validação das condições comerciais e técnicas efetivamente praticadas. Direitos legais irrenunciáveis são preservados."/>}
