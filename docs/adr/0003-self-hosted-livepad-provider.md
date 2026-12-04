# ADR-0003 — Provedor self-hosted LivePad

- **Status:** Aceita para implementação do servidor; integração na extensão fica para rodada posterior.
- **Data:** 03/12/2026
- **Decisores:** projeto Dontpad Live Sync.

## Contexto

O provider observado do Dontpad depende de um serviço externo sem API pública oficial documentada, sujeito a mudanças e limitação de frequência. Para aulas que precisam de uma opção controlada pelo próprio professor, é necessário oferecer um destino independente, com protocolo simples, autenticação para escrita e página pública de leitura.

O serviço proposto, LivePad, será implementado em Go e poderá ser operado em `https://pad.xuxaserver.live/`, atrás de Cloudflare Tunnel. O servidor não é a integração da extensão: a extensão ainda não seleciona nem chama este provider nesta rodada.

## Decisão

Adotar um servidor LivePad self-hosted com protocolo aberto **LivePad v1**, persistência local opcional e página de visualização somente leitura. A especificação HTTP v1 é:

| Método e rota | Semântica | Acesso |
| --- | --- | --- |
| `GET /api/v1/pads/{path}` | Lê snapshot JSON (`path`, `content`, `version`, `updatedAt`, `languageId`); pad ausente retorna conteúdo vazio, versão e data zero. | Público, somente leitura |
| `PUT /api/v1/pads/{path}` | Cria/atualiza o conteúdo com controle otimista de versão; conflito retorna `409`. | Bearer token obrigatório |
| `GET /api/v1/pads/{path}/events` | Snapshot inicial e atualizações em tempo real por Server-Sent Events (SSE). | Público, somente leitura |
| `GET /{path}` | Página web de leitura do pad, sem editor nem anúncios. | Público, somente leitura |

O `path` é validado estritamente pelo servidor e não pode ser usado como nome de arquivo. O token de escrita é configuração secreta do servidor. Alunos recebem apenas URLs de leitura e não recebem o token. O professor fornece o token à extensão por meio do `SecretStorage` do VS Code; segredo não deve ser persistido em configuração comum nem registrado em logs. A autenticação do endpoint de escrita falha fechada quando o servidor não está configurado.

A extensão deve continuar adotando seleção explícita por preset/provedor, sem permitir host arbitrário. O modelo multi-provedor aprovado para evolução é **XuxaServer LivePad + Dontpad + Self-Hosted compatível**: XuxaServer é a instância hospedada de referência, Dontpad permanece um provider separado, e instalações próprias podem implementar LivePad v1. Nenhum provider deve contornar limites, CAPTCHA ou políticas do Dontpad.

## Segurança e operação

- Leitura é pública por desenho: quem conhece ou obtém o link pode ver o código. O serviço não deve ser usado para dados pessoais, credenciais ou conteúdo confidencial.
- Toda escrita exige `Authorization: Bearer <token>` e usa comparação em tempo constante; a versão esperada evita sobrescrita acidental. `force` só permite ignorar o conflito depois de decisão explícita do cliente autenticado.
- Path é limitado e validado; os arquivos persistidos usam SHA-256 do path, gravação temporária e rename atômico.
- Conteúdo é limitado a 64 KiB UTF-8 por padrão. A página web trata conteúdo como texto (`textContent`), não HTML executável.
- O deploy de referência publica o serviço somente em `127.0.0.1:8080`, exposto externamente pelo Cloudflare Tunnel. O token deve ser longo, aleatório, fornecido por secret/env seguro e rotacionável.
- Logs nunca incluem conteúdo de pads nem token. HTTPS é responsabilidade do proxy/túnel na borda; a rede local do container não deve ser aberta publicamente.

## Consequências

### Positivas

- O professor controla hospedagem, segredo de escrita e persistência.
- SSE oferece leitura ao vivo sem polling agressivo e sem credenciais no navegador do aluno.
- Protocolo curto e independente permite instâncias self-hosted interoperáveis.
- O provider pode coexistir com Dontpad sem acoplar o domínio da extensão a um endpoint único.

### Negativas e riscos residuais

- A instância self-hosted precisa de operação, backup, atualização e proteção do token pelo professor.
- Links de leitura são públicos e não há histórico/recuperação de versões no MVP.
- Um token compartilhado não identifica individualmente o autor das gravações.
- Disponibilidade de `pad.xuxaserver.live` depende da VPS, DNS e Cloudflare Tunnel; não há SLA implícito.
- A integração na extensão, seleção do provider e armazenamento do token no `SecretStorage` serão implementados e revisados em rodada posterior.

## Referências

- [ADR-0001 — Integração com Dontpad](0001-dontpad-integration.md)
- [ADR-0002 — Seleção de provedor e endpoint de destino](0002-target-endpoint-selection.md)
- [`server/README.md`](../../server/README.md) — implementação e deploy do LivePad v1.
