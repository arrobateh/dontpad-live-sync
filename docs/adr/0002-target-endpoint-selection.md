# ADR-0002 — Seleção de provedor e endpoint de destino

- **Status:** Aceita
- **Data:** 03/12/2026
- **Contexto:** fundação da Fase 1; contratos propostos, ainda não implementados.

## Contexto e decisão

A seleção de provedor é feita por preset, não pela montagem livre de endpoints. O preset padrão é `dontpad`. A página de destino padrão é `https://dontpad.com/` acrescida de `pagePath` local; a integração pode oferecer `dontpadLiveSync.targetBaseUrl` configurável para alterar a base. A configuração é proposta e não implica que exista implementação funcional.

O destino web e a API observada são distintos: páginas usam `https://dontpad.com/{path}`; o protocolo observado na Fase 0 usa `https://api.dontpad.com`. Não há API pública oficial documentada. O provider deve validar e canonicalizar o destino antes de qualquer requisição, criar internamente os sufixos observados e falhar de forma segura diante de entradas inválidas ou redirecionamentos.

Outros provedores, se aprovados futuramente, devem ser selecionados por presets próprios e aplicar validação específica. Não aceitar host arbitrário como forma de seleção de provider.

## Contrato conceitual

```ts
type Target = { providerId: string; pagePath: string };
interface PublishingProvider {
  read(target: Target, options?: RequestOptions): Promise<ReadResult>;
  publish(target: Target, content: string, options: PublishOptions): Promise<PublishResult>;
  verify?(target: Target, expectedContent: string): Promise<VerifyResult>;
}
```

Tipos e interface acima descrevem contratos para implementação futura. Provider deve normalizar destino, validar conteúdo/limites e tratar respostas como resultado verificável; nunca reportar sucesso sem confirmação compatível.

## Salvaguardas obrigatórias C1–C6

- **C1 — NAT escolar e cooldown:** confirmação antes do primeiro POST; cooldown/guarda ao trocar a página; aviso de que IP compartilhado pode provocar 429; uma página exclusiva por sessão, intervalo recomendado de 10 s e nunca abaixo de 5,5 s; suspender em 429 sem retry em loop, bypass ou automação de Turnstile.
- **C2 — Bootstrap, conflito e single-flight:** GET inicial com `lastModified=0`; confirmar página preexistente; `force=false` padrão; conflito visível como `CONFLICT`, sem retry automático; resolução rápida e eventual `instructor_override` opt-in, somente após bootstrap; serialização single-flight e normalização CRLF para dirty-check.
- **C3 — Pinning e segurança:** vincular sessão ao `Uri`/`TextDocument` aprovado; denylist de arquivos/caminhos e scanner de segredos bloqueante antes de rede.
- **C4 — Canonicalização e redirecionamentos:** rejeitar portas explícitas, `..`, `//`, controles e rotas/sufixos reservados (`*.json`, `validate-turnstile`, `policy-*`); construir sufixos internamente; GET/POST com redirecionamento proibido.
- **C5 — Limite serializado e logs:** limite local de 64 KiB tanto para conteúdo UTF-8 quanto formulário URL-encoded final; mascarar `{path}` e não registrar conteúdo/body.
- **C6 — Governança e User-Agent:** iniciar consulta a `dontpad@jux.house` na Fase 1, sem bloquear geração/validação local do VSIX na Fase 6; validar User-Agent honesto e suspender diante de bloqueio, sem contorná-lo.

## Consequências

O preset separa identidade do provider da localização da página e mantém o protocolo externo isolado. `targetBaseUrl` configurável não relaxa validação nem permite redirecionamentos. O limite observado de 429 impede presumir suporte a múltiplas páginas ou escala. Esta ADR define arquitetura pretendida, não confirma requisições HTTP, sincronização ou interface já operacionais.

## Fontes

- [ADR-0001](0001-dontpad-integration.md)
- [PRD](../PRD.md), especialmente §§10, 13 e 14
- [Relatório de viabilidade da Fase 0](../reports/phase-0-viability-report.md)
- [Pesquisa do protocolo](../research/dontpad-integration.md)
