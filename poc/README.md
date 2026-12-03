# Dontpad Live Sync — PoC da Fase 0 (T002)

PoC isolada, sem dependências e sem inicialização de extensão/MVP. Usa APIs nativas do Node.js (`fetch`, `node:test`, `node:assert/strict` e `node:crypto`). Os arquivos TypeScript são executados diretamente por versões recentes do Node.js com suporte a type stripping; a execução foi validada no ambiente local Node `v26.12.1`.

## Testes unitários (somente mocks)

Na raiz do repositório:

```sh
node --test poc/dontpad-client.test.ts
```

Os testes substituem `fetch`; não fazem chamadas de rede ao Dontpad.

## PoC live (chamadas reais)

Na raiz do repositório:

```sh
node poc/run-live-poc.ts
```

O script gera um slug aleatório exclusivo `dontpad-live-sync-poc-test-<hex8>`, usa somente essa página de teste e grava as evidências sanitizadas em `docs/reports/poc-evidence.md`. Não publica conteúdo de terceiros nem dados pessoais. O relatório não registra slug, URL, texto nem hashes do conteúdo.

O script mantém pelo menos **5.500 ms entre o início de cada requisição real**, não repete automaticamente chamadas e interrompe a execução ao receber HTTP 429 (sem contornar Turnstile/rate limit). Os cenários incluem verificações exatas por GET, conflito de timestamp, `force=true`, conteúdo vazio e payloads de 16 KiB e 64 KiB. Ao final, se não houver bloqueio 429, tenta deixar a página vazia.

> A PoC live acessa o serviço externo e cria/atualiza uma página de teste. Execute-a somente quando houver autorização para esse acesso. Se o servidor responder 429, aguarde a revisão humana; não reexecute para contornar o limite.
