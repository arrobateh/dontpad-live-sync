# Plano de testes

## Estratégia

A execução padrão deve ser reproduzível e não depender do Dontpad real. Testes automatizados não fazem chamadas HTTP externas; clientes HTTP recebem `fetch` falso e o protocolo é simulado por `MockDontpadFetch`.

| Camada | Escopo | Execução / evidência |
|---|---|---|
| Unitários | Domínio, estados, snapshots, privacidade, scanner, scheduler, retries, HTTP, logger e Presentation. Relógios e dependências externas são substituídos por fakes/mocks. | `npm run test:unit` (incluído em `npm run verify`) |
| Integração mockada | Fluxo `SyncEngine` + `DontpadProvider` + `HttpClient`, incluindo bootstrap, publicação, conflito, rate limit e confirmação. O mock recusa hosts fora de `https://api.dontpad.com`. | `tests/unit/sync-engine-dontpad-integration.test.ts` e `tests/unit/security-and-resilience.test.ts` |
| Segurança — PRD §16.4 | Allowlist de URL/path, credenciais e portas, traversal, percent-encoding, Unicode/homógrafos, controles C0/C1, redirects, arquivos/segredos, pinning, logs sanitizados, conteúdo remoto inválido e limite de resposta. | `tests/unit/security-and-resilience.test.ts` |
| Resiliência — PRD §16.5 | Rate limit sem retry, HTTP 503 com Equal Jitter e limite de tentativas, timeout após gravação com reconciliação, conflito 400 e publicação de captive portal. | `tests/unit/security-and-resilience.test.ts` |
| PoC | Testes de contrato isolados da PoC, com `mockFetch` injetado para cobrir validação, leitura, publicação, verificação, erros e timeout. Não usar a rede real no teste automatizado. | `node --test poc/dontpad-client.test.ts` |
| Verificação de qualidade | Lint, TypeScript, unit tests e build. Formatação verificada separadamente. | `npm run verify` e `npm run format:check` |

Testes manuais com o serviço real não fazem parte da execução automatizada padrão; exigem autorização explícita, página de teste e frequência limitada, conforme o PRD §16.6.

## Comandos

```sh
npm run verify
npm run format:check
node --test poc/dontpad-client.test.ts
```

## Matriz resumida dos critérios de aceite (CA-001 a CA-015)

| Critério | Verificação resumida |
|---|---|
| CA-001 — Instalação segura | Ativação não inicia publicação automaticamente; verificar fluxo de inicialização sem sessão. |
| CA-002 — Compartilhamento | Integração mockada confirma publicação da versão mais recente dentro dos intervalos configurados. |
| CA-003 — Alterações não salvas | Teste do listener/engine entrega conteúdo da mudança em memória sem exigir salvamento. |
| CA-004 — Troca de aba | Pinning descarta alterações em URI diferente; coberto por teste unitário e suíte de segurança/resiliência. |
| CA-005 — Pausa | Teste do SyncEngine confirma ausência de novos envios após pausar. |
| CA-006 — Retomada | Teste do SyncEngine confirma revalidação e agendamento do snapshot atual. |
| CA-007 — Encerramento | Testes do engine/listener confirmam cancelamento, descarte da fila e ausência de novos envios. |
| CA-008 — Segredo detectado | Privacy Guard bloqueia antes de fetch e scanner não expõe o valor; suíte de segurança/resiliência. |
| CA-009 — Rate limit | HTTP 429 coloca o engine em `RATE_LIMITED` sem retry automático; suíte de segurança/resiliência. |
| CA-010 — Falha de conexão | Testes de retry/reconciliação confirmam editor independente e manutenção apenas do snapshot mais recente. |
| CA-011 — Deduplicação | Testes de integração e unitários confirmam ausência de publicação para conteúdo idêntico. |
| CA-012 — Isolamento | Fluxo de integração confirma leitura remota sem gravar conteúdo remoto em arquivos locais. |
| CA-013 — Acessibilidade | Testes/auditoria da interface verificam operação por teclado, leitor de tela, rótulos e estados não dependentes só de cor. |
| CA-014 — Alteração de destino | Testes de comandos/configuração confirmam que uma sessão ativa não muda de destino sem nova confirmação. |
| CA-015 — Publicação confirmada | Timeout com gravação remota é reconciliado por leitura; resposta inválida não marca sucesso nem altera `lastModified`. |

## Comandos de validação (Node, Go e E2E local)

| Camada | Comando | Observação |
|---|---|---|
| Formatação | `npm run format:check` | Verifica todo o repositório com Prettier |
| Extensão (lint, typecheck, unit, build) | `npm run verify` | 100% offline com mocks |
| PoC (Fase 0 — unitário) | `node --test poc/dontpad-client.test.ts` | Sem chamadas externas (não executar `poc/run-live-poc.ts`) |
| Servidor Go | `cd server && go vet ./... && go test ./...` | Ou via container `golang:1.24-alpine` |
| E2E local (servidor LivePad) | `npm run test:e2e` | Sobe container local em `127.0.0.1:18087`, testa HTML/CSP, claim-on-first-write, 403, atualização autenticada e SSE |

## Roteiro manual de acessibilidade (WCAG 2.2 A/AA)

1. **Somente teclado:** percorrer a página LivePad usando `Tab`, `Shift+Tab`, setas, `Enter`, `Espaço` e `Esc`; confirmar foco visível e não encoberto em todos os controles (`Linguagem`, `Tamanho da fonte`, `Pausar atualizações`, `Quebra de linha`, `Tema escuro`, `Copiar código`).
2. **Contraste e temas:** validar tema escuro, tema claro e modo de alto contraste do sistema (`forced-colors: active`), conferindo numeração de linhas, botões pressionados (`aria-pressed="true"`), estado `Copiado!` e bordas dos controles.
3. **Refluxo, espaçamento e zoom:** testar em largura de **320 CSS px**, **zoom de 200%** e aumento de espaçamento de texto; confirmar ausência de rolagem horizontal da página (rolagem horizontal restrita à área `.code-scroll` quando sem quebra de linha).
4. **Pausa local e cópia:** clicar em **Pausar atualizações**, enviar nova versão do servidor e confirmar que o código exibido e o texto copiado permanecem congelados; ao retomar, confirmar exibição da versão mais recente com anúncio único.
5. **Leitor de tela (NVDA / VoiceOver / Orca):** validar nomes, papéis e estados na página LivePad (região `role="group"`, `<select>` nativo de fonte, `<pre><code>` sem leitura da numeração, anúncios de cópia/pausa/reconexão em `#liveAnnouncer`) e no **VS Code real** o item da barra de status (`role="button"`, nome `"Abrir status do Dontpad Live Sync — <estado>"`).
