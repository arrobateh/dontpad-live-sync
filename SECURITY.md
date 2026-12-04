# Segurança

## Estado do produto

O projeto está em fundação. A extensão ainda não implementa publicação; não trate a PoC como produto pronto. Não envie segredos, credenciais, dados pessoais ou material confidencial a páginas Dontpad.

## Riscos conhecidos

- A API observada não é uma API pública oficial documentada e pode mudar.
- A Fase 0 observou HTTP 429 ao testar uma página distinta; não contorne limites, WAF ou CAPTCHA.
- Quem conhece a URL pode ler, editar ou apagar conteúdo; não há histórico/recuperação identificados.
- O serviço registra IPs e URLs segundo a pesquisa documentada.

## Reportar vulnerabilidade

Não abra issue pública com detalhes exploráveis ou dados sensíveis. Contate os mantenedores privadamente pelo canal de segurança configurado para o repositório; até que esse canal esteja publicado, solicite encaminhamento privado aos mantenedores do projeto. Inclua versão/commit, passos mínimos de reprodução e impacto, sem anexar credenciais ou conteúdo real.

Não há prazo de resposta ou política de divulgação coordenada formal estabelecidos neste estágio.

## Salvaguardas de arquitetura

As condições C1–C6 da [ADR-0001](docs/adr/0001-dontpad-integration.md) são mandatórias para futura habilitação de tráfego: suspensão em 429, sem bypass; bootstrap/conflito; pinning e scanner bloqueante; canonicalização e sem redirects; limite serializado/logs sanitizados; governança e User-Agent honesto.

## Segurança do Servidor Self-Hosted LivePad

- **Autenticação por página (*claim-on-first-write*):** o primeiro `PUT` em uma página livre emite um token aleatório de 32 bytes (retornado uma única vez em HTTP 201); o servidor armazena apenas o hash SHA-256 e valida atualizações subsequentes com `crypto/subtle.ConstantTimeCompare`.
- **Proteção contra XSS e vazamento:** a página web somente leitura aplica CSP estrita com nonce (`script-src 'nonce-...'`, `style-src 'nonce-...'`, sem `unsafe-inline`), não carrega CDNs externas e renderiza código exclusivamente via nós DOM e `textContent`.
- **Proteção contra abuso e SSRF:** limite de 64 KiB por pad, TTL de 10 dias (`240h`), teto global de pads, rate limit de criação por IP e rejeição de hosts locais/IPs privados na extensão para endpoints customizados.
