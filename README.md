# Dontpad Live Sync

> Projeto em fase inicial de fundação. A extensão de VS Code ainda não oferece sincronização funcional: não há envio HTTP nem interface de produto operacional.

Projeto open source proposto para compartilhar um documento do VS Code com uma página Dontpad. A Fase 0 demonstrou o protocolo observado em uma PoC controlada; isso não constitui API oficial, autorização do serviço nem garantia de operação.

## Destino e provedores

O desenho seleciona o provider por preset (`dontpad` por padrão). A página padrão combina `https://dontpad.com/` com um `pagePath` local. A opção `dontpadLiveSync.targetBaseUrl` é configurável no desenho, ainda não implementada. O protocolo observado usa `api.dontpad.com` para leitura/publicação; não há API pública oficial documentada.

## Limites e segurança

GO condicional para o MVP foi aprovado em 03/12/2026, sujeito às C1–C6 da [ADR-0001](docs/adr/0001-dontpad-integration.md). A PoC observou HTTP 429 ao testar página distinta. Não há suporte demonstrado a múltiplas páginas ou garantia de escala. Páginas são acessíveis e editáveis por quem conhece a URL, sem histórico/recuperação. Não use para segredos, dados pessoais ou conteúdo confidencial. O projeto não contorna rate limits nem CAPTCHA.

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [PRD](docs/PRD.md)
- [ADR de integração](docs/adr/0001-dontpad-integration.md)
- [ADR de seleção de destino](docs/adr/0002-target-endpoint-selection.md)
- [README em português](README.pt-BR.md)
- [Contribuição](CONTRIBUTING.md) · [Segurança](SECURITY.md)

## Licença

[MIT](LICENSE). A licença do projeto não representa endosso ou autorização do Dontpad.
