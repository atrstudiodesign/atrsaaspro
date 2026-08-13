# Modelo de contrato — ATR Studio

Status: **Referência de documentação / não implementar automaticamente ainda**

## Fonte visual e estrutural

Referência externa informada para o futuro gerador de contratos:

https://atrstudiopro.base44.app/contratodesign

## Uso planejado no ATR SAAS

Este material deve permanecer como **modelo de referência na Área de Documentação** e ser aplicado posteriormente quando o módulo gerar contratos formais.

Fluxo previsto:

1. Orçamento
2. Proposta
3. Aprovação
4. Contrato
5. Assinatura

## Regras para o futuro gerador de contrato

- Não substituir o conteúdo jurídico por um layout de cupom.
- Contrato completo deve continuar em formato formal A4/PDF, organizado em cláusulas.
- O modelo de referência acima orientará identidade visual, hierarquia, capa, apresentação e acabamento do documento.
- O sistema poderá gerar também um resumo compacto do contrato para WhatsApp/impressão, separado do contrato formal.
- Dados empresariais devem vir das Configurações da empresa/tenant, nunca ficar hard-coded no documento final.
- Para a ATR Studio, usar a identidade e os dados cadastrados da empresa no ATR SAAS no momento da geração.
- Preservar número do contrato, contratante, contratado, objeto, valor, vigência, condições, assinaturas, aceite e trilha de auditoria.
- A geração futura deve permitir versionamento do contrato e registrar qual modelo foi utilizado.

## Tipos de saída previstos

- `contract.summary` — resumo compacto / comprovante
- `contract.full` — contrato formal completo

## Observação

Esta referência foi registrada agora apenas como documentação para evitar antecipar uma implementação incompleta. Quando a fase de contratos for executada, o conteúdo e o comportamento da página de referência devem ser revisados novamente antes de transformar o modelo em template do sistema.
