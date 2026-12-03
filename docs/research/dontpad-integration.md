# Integração com Dontpad — protocolo observado

**Data da verificação:** 30/11/2026  
**Escopo:** protocolo observado no cliente web e na PoC da Fase 0. Não é uma API oficial documentada.

## Hosts e fluxo

- **Páginas web:** `https://dontpad.com/{path}`. O site é servido atrás do Cloudflare. Um GET direto a uma página nova pode retornar o shell HTML com HTTP 404; o cliente web carrega o conteúdo pela API.
- **API observada:** `https://api.dontpad.com`. Wrappers antigos que usam `dontpad.com/{path}` não refletem o host atual da API.
- As operações públicas observadas não exigem cookies nem autenticação. Um `session-token` no `localStorage` só é emitido após resolução do Cloudflare Turnstile quando ocorre HTTP 429; a integração não deve tentar contornar essa proteção.

## Endpoints e formatos observados

### Leitura

```http
GET https://api.dontpad.com/{path}.body.json?lastModified={ts}
```

Resposta JSON observada:

```json
{
  "changed": true,
  "body": "conteúdo ou null",
  "lastModified": 1234567890,
  "ads": false
}
```

`ads` é opcional. Para página ainda inexistente, `body` pode ser `null`; a PoC normaliza esse valor para texto vazio. O parâmetro `lastModified` é usado pelo cliente para verificar alterações desde o timestamp informado.

### Publicação

```http
POST https://api.dontpad.com/{path}
Content-Type: application/x-www-form-urlencoded;charset=UTF-8
```

Campos do formulário:

| Campo | Conteúdo |
|---|---|
| `text` | Texto a publicar |
| `lastModified` | Timestamp conhecido da página |
| `force` | `true` ou `false` |

Em sucesso, a resposta é um JSON numérico com o novo `lastModified`.

### Subpáginas

```http
GET https://api.dontpad.com/{path}.menu.json
```

Este endpoint retorna o menu de subpáginas. A PoC documentada não testa esse endpoint live; seu comportamento aqui é registrado como protocolo verificado, não como resultado da PoC.

## Erros e concorrência

| Condição | Resposta observada | Tratamento recomendado |
|---|---|---|
| Timestamp desatualizado e `force=false` | HTTP 400; JSON `{ "error": "update-timestamp-mismatch" }` | Reler, apresentar conflito e não sobrescrever silenciosamente. |
| `force=true` | Sobrescreve e retorna novo timestamp | Usar somente sob política explícita de confirmação/consistência; nunca como retry automático indiscriminado. |
| Limite de subpáginas | JSON `{ "error": "nesting-limit-reached" }` | Informar erro; não repetir automaticamente. |
| Limitação de frequência | HTTP 429 | Suspender publicação e não tentar bypass nem resolver Turnstile automaticamente. |

O cliente PoC classifica esses casos como `timestamp_mismatch`, `nesting_limit` e `rate_limited`, respectivamente. Também trata erros HTTP 5xx/4xx, timeout, rede, resposta inválida, payload acima do limite local configurado e redirecionamento bloqueado.

## Comportamento do navegador do estudante

No script verificado `dontpad-2025-08-13.js`, o navegador consulta alterações automaticamente a cada 5.000 ms (`TIME_TO_SAVE = 5000`), mas somente se a aba estiver visível (`!document.hidden`) e o textarea não estiver sujo (`!isDirty()`). A consulta usa `.body.json?lastModified={ts}`. Quando `changed === true`, o textarea é atualizado sem recarregar a página.

Ao digitar no textarea, o cliente passa a chamar `save()` em vez de `update()`. Portanto, edição manual durante uma aula pode sobrescrever conteúdo ou provocar conflito de timestamp. O sync externo deve tratar edição concorrente como condição normal, não presumir exclusividade.

## Projetos open source pesquisados

- Wrappers não oficiais, como `GabrielDuarteMG/DontpadJs` e `nettoclaudio/dontpad-cli`, historicamente usam endpoints antigos em `dontpad.com` e relatam HTTP 429/Cloudflare sob uso intenso.
- Clones como `huynhsamha/dontpad`, `baioc/padnt` e `valcinei/donuts-pad` demonstram demanda por alternativas, mas exigem infraestrutura própria, fora do escopo do MVP.
- Extensões VS Code dedicadas a sync ao vivo com Dontpad são raras ou inexistentes na pesquisa da Fase 0; a ausência de API oficial e o rate limiting são barreiras relevantes.

## Evidência da PoC

O relatório [`../reports/poc-evidence.md`](../reports/poc-evidence.md) registra preparação e cenários a–i aprovados: 10/10 cenários (h dividido em 16 KiB e 64 KiB), além da preparação aprovada. Foram 24 requisições reais na execução protocolada, espaçadas por pelo menos 5.500 ms; média observada de 452,5 ms e nenhum HTTP 429 naquela página exclusiva. Os payloads de 16 KiB e 64 KiB passaram por comparação exata e SHA-256. Os testes unitários mockados passaram em 16/16.

Em teste adicional, cerca de dois minutos depois, uma segunda página distinta, a partir do mesmo IP, recebeu HTTP 429 (`rate_limited`). Esse resultado confirma que o sucesso na primeira página não demonstra capacidade de operar em várias páginas. A PoC suspende o envio diante de 429, sem bypass.

A implementação de referência está em `poc/dontpad-client.ts` (fora do escopo de edição desta documentação). Ela restringe destinos a URLs HTTPS de `dontpad.com`/`www.dontpad.com`, direciona chamadas para `api.dontpad.com`, usa timeout padrão de 10.000 ms e limite local padrão de publicação de 65.536 bytes. Esses são padrões da PoC, não limites oficiais publicados pelo Dontpad.
