# Arquitetura

## Estado

Este documento registra a arquitetura planejada do PRD e das ADRs; não descreve componentes já implementados. O repositório contém atualmente documentação de produto e uma PoC em `poc/`, fora do produto da extensão. Não há aqui evidência de sincronização, envio HTTP ou UI operacional.

## Estilo e responsabilidades

O desenho é modular e inspirado em Ports and Adapters:

| Camada | Responsabilidade planejada |
|---|---|
| Domain | Regras e conceitos `SyncSession`, `DocumentSnapshot`, `SyncState`, `ProviderCapabilities`, `SyncResult` |
| Application | Casos de uso de sessão/publicação, scheduler e proteção de privacidade |
| Ports | Contratos para provider, fonte de documento, configuração, logger e relógio |
| Infrastructure | Adaptadores do provedor, HTTP, configuração, scanner e logs |
| Presentation | Integração futura com comandos, eventos e interface do VS Code |

O domínio não deve depender do VS Code nem do Dontpad. Um adaptador traduz o protocolo externo; a camada de apresentação integra a IDE.

## Seleção de destino

O preset identifica o provedor (padrão `dontpad`). Para Dontpad, a página web padrão deriva de `https://dontpad.com/` e `pagePath` local. `dontpadLiveSync.targetBaseUrl` é uma opção configurável proposta para a base, sujeita a validação; não permite host arbitrário nem substitui o preset. O protocolo observado separa página web (`dontpad.com`) da API (`api.dontpad.com`) e não é uma API oficial documentada. Ver [ADR-0002](adr/0002-target-endpoint-selection.md).

## Contratos conceituais

```ts
interface PublishingProvider {
  read(target: Target, options?: RequestOptions): Promise<ReadResult>;
  publish(target: Target, content: string, options: PublishOptions): Promise<PublishResult>;
  verify?(target: Target, expectedContent: string): Promise<VerifyResult>;
}
```

É contrato proposto, não símbolo encontrado em código do produto. O contrato deve representar resultado e erros distinguíveis (incluindo limitação, conflito, rede, timeout e resposta inválida), sem converter falha em sucesso. Validar destino antes de rede; verificar quando aplicável; não sobrescrever conflito silenciosamente.

## Fluxo futuro

```text
Documento autorizado no VS Code
              |
              v
    Controle de sessão/aplicação
              |
              v
      Privacy Guard e validação
              |
              v
     Scheduler (debounce/fila)
              |
              v
        PublishingProvider
              |
              v
    Adaptador do preset escolhido
              |
              v
        Serviço externo
```

O fluxo pretendido é unidirecional: IDE → provedor. Conteúdo remoto não deve alterar documento local. A sequência é arquitetura-alvo, não comportamento presente.

## Regras arquiteturais e salvaguardas

Aplicam-se integralmente C1–C6 da [ADR-0001](adr/0001-dontpad-integration.md): controle conservador de frequência/NAT e 429; bootstrap, conflito, `force=false` e single-flight; pinning de documento e bloqueios de segurança; canonicalização estrita e sem redirects; limites de 64 KiB para UTF-8 e payload serializado e logs sem conteúdo; governança e User-Agent honesto, sem evasão.

O relatório de Fase 0 observou 429 em página distinta. Portanto, a arquitetura não presume múltiplas páginas por sessão/IP, escala ou SLA. O uso público da página, edição por terceiros e ausência de recuperação devem ser comunicados.

## Fontes

[PRD](PRD.md) §§10–14; [ADR-0001](adr/0001-dontpad-integration.md); [ADR-0002](adr/0002-target-endpoint-selection.md); [relatório de viabilidade](reports/phase-0-viability-report.md).

## Evolução Multi-provedor e Servidor LivePad (Go)

A extensão atualmente roteia publicações via `ProviderRegistry` (`src/infrastructure/providers/provider-registry.ts`) entre:
- **`LivePadProvider` (`livepad`, padrão no manifesto):** comunica-se com `https://pad.xuxaserver.live/` ou servidores self-hosted compatíveis HTTPS (com bloqueio anti-SSRF contra `localhost`/IPs privados), usando `PUT /api/v1/pads/{path}` com *claim-on-first-write* e tokens por página no `SecretStorage`.
- **`DontpadProvider` (`dontpad`, opcional):** comunica-se com `https://api.dontpad.com` sob as salvaguardas da ADR-0001.

O diretório `server/` contém o servidor Go 1.24 (stdlib pura) com API v1, SSE em tempo real, TTL de 10 dias, cache limitado em memória + persistência atômica por hash SHA-256 e página web somente leitura com CSP estrita com nonce.
