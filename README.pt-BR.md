# Dontpad Live Sync

> Projeto em fase inicial de fundação. A extensão para VS Code ainda não oferece sincronização funcional: não há envio HTTP nem interface de produto operacional.

Projeto open source proposto para compartilhar um documento do VS Code com uma página do Dontpad. A Fase 0 demonstrou o protocolo observado em uma PoC controlada; isso não equivale a API oficial, autorização do serviço ou garantia de operação.

## Destino e provedores

O desenho seleciona o provedor por preset (`dontpad` por padrão). O destino de página padrão é `https://dontpad.com/` mais um `pagePath` local. `dontpadLiveSync.targetBaseUrl` é uma opção configurável planejada, ainda não implementada. O protocolo observado usa `api.dontpad.com` para leitura/publicação e não há API pública oficial documentada.

## Limitações e segurança

O GO condicional para o MVP foi aprovado em 03/12/2026, sujeito às condições C1–C6 da [ADR-0001](docs/adr/0001-dontpad-integration.md). A PoC observou HTTP 429 em uma página distinta. Não foi demonstrado suporte a várias páginas nem escala. Qualquer pessoa que conheça a URL pode ler, editar ou apagar a página; o serviço não oferece histórico/recuperação identificados. Não use para conteúdo confidencial, credenciais ou dados pessoais. Não há bypass de limites ou CAPTCHA.

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [PRD](docs/PRD.md)
- [ADR-0001](docs/adr/0001-dontpad-integration.md) · [ADR-0002](docs/adr/0002-target-endpoint-selection.md)
- [Contribuição](CONTRIBUTING.md) · [Segurança](SECURITY.md) · [Código de conduta](CODE_OF_CONDUCT.md)

## Licença

[MIT](LICENSE). A licença não significa endosso ou autorização do Dontpad.
