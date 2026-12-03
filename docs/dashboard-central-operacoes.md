# Central de Operações ATR
A composição é restrita ao painel de marketing/agências. Navegação, login, autorização, trocas de empresa e demais nichos mantêm o fluxo do ATR SaaS. Referência visual: composição escura com navegação, indicadores, quatro serviços Google, gráfico, clientes, atividades e fila de manutenção. Os valores do mockup não são dados.

## Dados e sincronização
| Bloco | Fonte | Regra de apresentação |
|---|---|---|
| Clientes | `/clients` da empresa ativa | Contagem de cadastrados; não presume status ativo. Lista informa vínculos cadastrados, não conexão verificada. |
| Tarefas/manutenções | `/tasks`, `/projects` | Fila e filtros derivam de registros existentes. Nova tarefa usa o endpoint existente, com permissões e recarga após gravar. |
| Google Ads, Search Console, GA4 | `google-insights`: histórico, alvo e diagnóstico | Usa snapshots com sucesso da propriedade configurada para o tenant. O recorte de períodos curtos só usa séries que cobrem o intervalo; totais de períodos diferentes nunca são misturados. |
| Perfil da Empresa | Cadastro de localização já existente no cliente | Sem coletor de métricas no endpoint atual. Mostra lacuna, não inventa conexão, notas, avaliações ou interações. |
| Receita de campanhas | Não disponível na resposta atual | Investimento não é receita. Falta adicionar atribuição e identidade da moeda por conta. |
| Atividades | Mudanças em tarefas e snapshots | Não representa trilha de auditoria geral e não expõe payloads de auditoria. |

As consultas prioritárias são independentes e canceladas na desmontagem. A troca de tenant remonta o painel e não reutiliza respostas da empresa anterior. Histórico é carregado depois; o renderizador dos gráficos é sob demanda e animações respeitam preferência de movimento reduzido. Falha/permissão/ausência não viram zero.

## O que precisa ser validado antes de merge
- Preview autenticada em desktop e celular e teste de navegação, filtros, criação e recuperação de tarefa com fixture autorizada; não publicar conteúdo nem criar tarefas reais em cliente sem validação.
- Verificar dois tenants e uma função sem permissão. Confirmar nenhum dado remanescente após trocar de empresa e que a API barra alterações não autorizadas.
- Confirmar execução automática da fila Google e as propriedades realmente autorizadas. O diagnóstico atual sinaliza que a fila precisa de executor autenticado.
- Para cobertura integral: registrar mapeamentos de propriedades por cliente com checagem no servidor; implementar coleta real do Perfil da Empresa; disponibilizar série diária no Ads e moeda por conta; validar atribuição de receita e métricas únicas por período. Só então habilitar essas métricas como reais.
- Medir carregamento frio e quente no mesmo ambiente e viewport, comparando Dashboard antigo e novo. O novo fluxo evita bloquear todo o Dashboard em chamadas Google; melhora de tempo ainda não foi medida.
