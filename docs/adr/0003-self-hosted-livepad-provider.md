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
| `PUT /api/v1/pads/{path}` | Cria/atualiza o conteúdo com controle otimista de versão; o primeiro PUT em pad inexistente ou expirado emite um token aleatório de escrita uma única vez (`201`); atualizações exigem esse token e conflito retorna `409`. | Claim-on-first-write; Bearer token por pad nas atualizações |
| `GET /api/v1/pads/{path}/events` | Snapshot inicial e atualizações em tempo real por Server-Sent Events (SSE). | Público, somente leitura |
| `GET /{path}` | Página web de leitura do pad, sem editor nem anúncios. | Público, somente leitura |

O `path` é validado estritamente pelo servidor e não pode ser usado como nome de arquivo. A escrita usa **claim-on-first-write** por página: o primeiro `PUT` em um path inexistente (ou expirado) não exige token; o servidor gera um `writeToken` criptograficamente aleatório de 32 bytes (64 caracteres hexadecimais), guarda somente seu hash SHA-256 no pad e o devolve uma única vez na resposta `201 Created`. O professor deve guardar esse segredo de forma segura (na extensão, via `SecretStorage`, quando essa integração for implementada). O token não pode ser recuperado pelo servidor nem reaparece em respostas posteriores.

Atualizações seguintes exigem `Authorization: Bearer <writeToken>`, validado em tempo constante contra o hash daquele pad. Um token de outra página, ausente ou incorreto resulta em `403 Forbidden`. O endpoint de leitura e a página pública não exigem credenciais; alunos continuam 100% somente leitura por `GET /{path}` e SSE. A extensão continuará adotando seleção explícita por preset/provedor, sem permitir host arbitrário. O modelo multi-provedor aprovado para evolução é **XuxaServer LivePad + Dontpad + Self-Hosted compatível**: XuxaServer é a instância hospedada de referência, Dontpad permanece um provider separado, e instalações próprias podem implementar LivePad v1. Nenhum provider deve contornar limites, CAPTCHA ou políticas do Dontpad.

## Segurança e operação

- Leitura é pública por desenho: quem conhece ou obtém o link pode ver o código. O serviço não deve ser usado para dados pessoais, credenciais ou conteúdo confidencial.
- Somente a primeira escrita de uma página não reivindicada é anônima; todas as atualizações validam o token por página em tempo constante. A versão esperada evita sobrescrita acidental; `force` só ignora conflito depois de decisão explícita do cliente autenticado.
- Path é limitado e validado; os arquivos persistidos usam SHA-256 do path, gravação temporária e rename atômico. O hash SHA-256 do writeToken fica no arquivo privado, nunca nas respostas públicas de GET ou SSE.
- Conteúdo é limitado a 64 KiB UTF-8 por padrão. A página web trata conteúdo como texto (`textContent`), não HTML executável.
- Proteções padrão para operação na VPS: TTL de 10 dias (`LIVEPAD_PAD_TTL=240h`) com limpeza periódica e expiração lazy; cache em memória limitado a 200 pads (`LIVEPAD_MAX_MEMORY_PADS=200`) com fallback em disco; teto de 2.000 pads ativos (`LIVEPAD_MAX_PADS=2000`); e limite de 10 criações por hora por IP (`LIVEPAD_CREATE_RATE_LIMIT=10`), aplicado somente a pads novos.
- O deploy de referência publica o serviço somente em `127.0.0.1:8080`, exposto externamente pelo Cloudflare Tunnel. Não há segredo global obrigatório de servidor.
- Logs nunca incluem conteúdo de pads nem token. HTTPS é responsabilidade do proxy/túnel na borda; a rede local do container não deve ser aberta publicamente.

## Consequências

### Positivas

- O professor controla hospedagem, tokens de escrita por página e persistência, sem provisionar um segredo global.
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

## Histórico vs. Estado Atual

- **Decisão inicial (histórica):** token global único via `LIVEPAD_WRITE_TOKEN`.
- **Estado atual implementado:** substituído por *claim-on-first-write* (token automático por página armazenado apenas como hash SHA-256 no servidor e por URL com hash no `SecretStorage` do VS Code), TTL padrão de 10 dias (`240h`), cache limitado em memória (200 pads), teto global (2.000 pads), rate limit na criação por IP (10/hora) e interface web acessível (WCAG 2.2 A/AA como referência, incluindo pausa/retomada local de atualizações, `<select>` nativo de fonte e `<pre><code>`).
