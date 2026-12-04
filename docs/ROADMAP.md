# Roadmap

Fases e versões conforme o PRD. O status abaixo reflete a validação de T027/T028 em 03/12/2026.

| Fase                        | Versão    | Escopo/entregáveis do PRD                                                                    | Status                                           |
| --------------------------- | --------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 0 — Pesquisa e viabilidade  | 0.0.1     | Pesquisa, validação de regras, PoC, testes controlados, relatório e decisão                  | Concluída; GO condicional aprovado em 03/12/2026 |
| 1 — Fundação                | 0.0.2     | Repositório, TypeScript, lint, testes, estrutura, contratos, CI e documentação inicial       | Concluída                                        |
| 2 — Núcleo de sincronização | 0.0.3     | Session Controller, snapshot, engine, scheduler, deduplicação, retry, concorrência e estados | Concluída                                        |
| 3 — Integração              | 0.0.4     | Provider Dontpad, HTTP, validação, publicação/verificação, respostas e mocks                 | Concluída                                        |
| 4 — Interface               | 0.0.5     | Comandos, listener, status, configurações, notificações e i18n                               | Concluída                                        |
| 5 — Segurança e qualidade   | 0.0.6     | Privacy Guard, scanner, bloqueios, Workspace Trust, logs, testes, acessibilidade e auditoria | Concluída                                        |
| 6 — MVP                     | 0.1.0     | Extensão funcional, VSIX, documentação, testes e release após aprovação                      | Em validação (T027/T028)                         |
| 7 — Piloto educacional      | 0.2.0     | Piloto, feedback e ajustes de usabilidade                                                    | Planejada                                        |
| 8 — Release pública         | 1.0.0     | Marketplace, documentação, políticas e release estável                                       | Planejada                                        |
| 9 — Expansão                | A definir | IntelliJ, PyCharm, Jupyter, múltiplos documentos e outros provedores                         | Planejada                                        |

## Condições da Fase 0

GO condicional não é autorização irrestrita nem evidência de produto pronto. O MVP permanece limitado pelas C1–C6 da [ADR-0001](adr/0001-dontpad-integration.md). Consulta ao mantenedor e validação de governança/User-Agent devem começar na Fase 1; bloqueios devem suspender o trabalho de integração sem qualquer bypass.

O MVP da Fase 6 implementa sincronização, envio HTTP e interface operacional; a validação do pacote local e dos critérios T027/T028 ainda está em andamento. Releases públicas e piloto permanecem condicionados à aprovação das fases correspondentes.

Fonte: [PRD §19](PRD.md), relatório da [Fase 0](reports/phase-0-viability-report.md) e estado registrado para T007.
