# Evidências da PoC live — Dontpad Live Sync (T002)

- Resultado geral: **PASS**
- Cenários solicitados (a–i, com h dividido em 16/64 KiB): 10/10 PASS; preparação: PASS; 0 FAIL, 0 SKIPPED
- Requisições reais da execução protocolada: 24 (mais 2 GETs diagnósticos prévios, sem publicação)
- Intervalo mínimo configurado entre inícios de requisições: 5500 ms
- Página: slug exclusivo de teste, omitido/anonimizado (não registrar URL nem conteúdo no relatório)
- HTTP 429 recebido: não

| Cenário | Resultado | Payload (bytes UTF-8) | Requisições (método/status/latência) | Observação |
|---|---:|---:|---|---|
| Preparação: leitura inicial da página exclusiva | PASS | 0 | GET/200/466 ms | timestamp inicial recebido |
| (a) texto simples | PASS | 45 | POST/200/446 ms; GET/200/465 ms | publicação e comparação exata/SHA-256 confirmadas |
| (b) código Python com indentação de 4 espaços | PASS | 97 | POST/200/442 ms; GET/200/418 ms | publicação e comparação exata/SHA-256 confirmadas |
| (c) código SQL | PASS | 64 | POST/200/442 ms; GET/200/409 ms | publicação e comparação exata/SHA-256 confirmadas |
| (d) UTF-8 PT-BR, matemática e emojis | PASS | 72 | POST/200/419 ms; GET/200/416 ms | publicação e comparação exata/SHA-256 confirmadas |
| (e) código com tabulações | PASS | 57 | POST/200/549 ms; GET/200/412 ms | publicação e comparação exata/SHA-256 confirmadas |
| (f) atualização, conflito de timestamp e force=true | PASS | 31 | POST/200/424 ms; POST/200/434 ms; POST/400/513 ms; POST/200/429 ms; GET/200/406 ms | timestamps corretos aceitos; timestamp desatualizado rejeitado; force=true e verify confirmados |
| (g) conteúdo vazio | PASS | 0 | POST/200/450 ms; GET/200/402 ms | publicação e comparação exata/SHA-256 confirmadas |
| (h1) conteúdo controlado de 16 KiB | PASS | 16384 | POST/200/548 ms; GET/200/411 ms | publicação e comparação exata/SHA-256 confirmadas |
| (h2) conteúdo controlado de 64 KiB | PASS | 65536 | POST/200/700 ms; GET/200/425 ms | publicação e comparação exata/SHA-256 confirmadas |
| (i) limpeza final (conteúdo vazio) | PASS | 0 | POST/200/431 ms; GET/200/403 ms | página deixada vazia e confirmada |

## Métricas agregadas

- Latência média observada no transporte (sem conteúdo): 452.5 ms
- Diagnóstico prévio: 2 GETs em páginas aleatórias exclusivas, ambos HTTP 200 (496 ms e 492 ms), sem publicação; identificaram que a página ainda inexistente pode retornar `body` não-string. O cliente normaliza `body:null` para string vazia.
- Status HTTP observados: 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 400, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200

Este relatório contém somente métricas e resultados. Não inclui o slug, a URL da página, texto publicado, hashes do conteúdo ou dados pessoais.
