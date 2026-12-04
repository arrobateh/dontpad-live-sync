# Changelog

Alterações relevantes do projeto. O formato segue, de forma adaptada, Keep a Changelog.

## [0.1.0] — 2026-12-03 — MVP

### Adicionado

- MVP funcional com configuração de destino, início/pausa/retomada, estado na barra e resolução explícita de conflitos.
- Manifesto de publicação, ícone PNG, documentação de uso e empacotamento local do VSIX.
- Verificação de consistência entre versão do pacote/código e chaves de localização.

### Segurança e distribuição

- Avisos sobre páginas públicas, redes escolares com IP compartilhado/NAT, cooldown de 10 minutos e limites do serviço.
- Pacote VSIX restrito aos arquivos de execução e documentação de distribuição.

## [0.0.6] — 2026-12-03

### Adicionado

- Suíte dedicada de segurança e resiliência para URL/path, proteção contra segredos, pinning, redirects, limites HTTP, retries, timeout, conflito e respostas inválidas, totalmente offline.
- Políticas consolidadas de privacidade e plano de testes com matriz CA-001 a CA-015.

### Alterado

- Atualização da versão da extensão e do User-Agent para 0.0.6 via `EXTENSION_VERSION`.

## [0.0.5] — 2026-12-03

### Adicionado

- Interface VS Code com comandos, barra de status acessível, notificações, configuração local do destino e internacionalização EN/PT-BR.
- Listener do documento fixado e composição completa com encerramento/dispose de recursos.
- Testes unitários da camada Presentation sem chamadas HTTP reais.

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
