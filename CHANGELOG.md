# Changelog

Alterações relevantes do projeto. O formato segue, de forma adaptada, Keep a Changelog.

## [0.0.4] — 2026-12-03

### Adicionado

- Integração HTTP offline-testável do provedor Dontpad, com redirects bloqueados, timeout/abort, validação de respostas, limites de payload e verificação SHA-256 sob demanda.
- Logger sanitizado, mock local do protocolo e testes unitários/de integração para bootstrap, publicação, conflito e rate limit.

## [0.0.3] — 2026-12-03

### Adicionado

- Núcleo de sincronização com snapshots normalizados, sessão pinada, estados validados, deduplicação, scheduler coalescente e retry com backoff.
- Bootstrap remoto obrigatório, proteção de privacidade, política de conflito segura e publicação única forçada após confirmação explícita.
- Testes unitários determinísticos para estados, retries, concorrência, temporização e condições de segurança.

## [0.0.2] — 2026-12-03

### Adicionado

- Documentação inicial de arquitetura, roadmap, contratos e seleção de destino.
- Documentos comunitários e licença MIT.
- Registro de status da ADR-0001 após aprovação humana do GO condicional.

### Observação

Esta versão documental não implica que sincronização, requisições HTTP ou UI da extensão estejam implementadas.
