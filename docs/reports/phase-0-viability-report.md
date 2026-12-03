# Relatório de viabilidade — Fase 0

**Projeto:** Dontpad Live Sync  
**Data de consolidação:** 30/11/2026  
**Decisão recomendada:** **GO CONDICIONAL** para MVP v0.1.0, sujeito à aprovação humana e às condições deste relatório.

## 1. Objetivo e resultado executivo

A Fase 0 verificou o protocolo atual do Dontpad, pesquisou limitações técnicas e políticas, e executou uma PoC controlada. O fluxo básico de leitura/publicação funcionou nos cenários executados. Entretanto, teste adicional em uma segunda página distinta, cerca de dois minutos após a primeira e a partir do mesmo IP, recebeu HTTP 429 (`rate_limited`). Portanto, a evidência autoriza apenas um MVP de escopo restrito e conservador; não demonstra operação em múltiplas páginas nem escala de produção.

Recomenda-se **GO CONDICIONAL** para MVP v0.1.0: os testes da PoC sustentam viabilidade técnica básica, mas o limite de frequência, a ausência de API oficial, a edição por terceiros e as políticas exigem salvaguardas obrigatórias e aprovação humana antes do início.

## 2. Plano de execução e dependências

| Tarefa | Escopo na Fase 0 | Resultado/estado documentado |
|---|---|---|
| T001 | Pesquisa técnica do protocolo, endpoints e comportamento do cliente web | Pesquisa acionada ao Pesquisador Tech e complementada/validada diretamente pelo Orquestrador. Protocolo atual identificado em `api.dontpad.com`. |
| T002 | Prova de conceito de cliente e testes | PoC implementada em `poc/`; testes unitários mockados 16/16 PASS e execução live controlada PASS. Detalhes em [`poc-evidence.md`](poc-evidence.md). |
| T003 / T004-REVIEW | Revisão independente de arquitetura, segurança e Go/No-Go (PRD §20.8) | Dev Senior emitiu parecer: **APROVAR COM CONDIÇÕES ADICIONAIS**, GO CONDICIONAL para MVP v0.1.0; condições C1–C6 incorporadas neste relatório e na ADR. |
| T004 | Consolidação dos entregáveis da Fase 0 | Pesquisa, ADR e relatório de viabilidade documentados. |

### Visão das próximas fases bloqueadas

O MVP v0.1.0 e fases posteriores não devem começar antes de aprovação humana do GO condicional e validação dos critérios de aceite aplicáveis. A possível publicação no VS Code Marketplace permanece condicionada, entre outros pontos, a consulta formal ao mantenedor (`dontpad@jux.house`). Não há neste conjunto de evidências um plano detalhado ou datas para fases posteriores; não se atribuem cronograma ou escopo adicional.

## 3. Agentes e ambiente utilizados

| Ambiente | Agente/papel | Participação registrada |
|---|---|---|
| VPS OpenBot (coordenação) | Mimir — Orquestrador | Coordenação; pesquisa de T001 complementada e validada diretamente. |
| VPS OpenBot | Clark — Pesquisador Tech | Acionado para T001. |
| VPS OpenBot | Dev Senior | Revisão independente de arquitetura, segurança e Go/No-Go. |
| Pop!_OS via Tailscale/SSH | OpenCode v2.4.3, agente build, modelo `github-copilot/auto` | Implementação da PoC, testes e documentação no repositório. |

## 4. Síntese da pesquisa técnica e de políticas

- O host das páginas é `https://dontpad.com/{path}`; o host atual de API observado é `https://api.dontpad.com`. Páginas novas podem retornar shell HTML com HTTP 404 no GET direto, embora o JS carregue conteúdo via API.
- A leitura usa `GET /{path}.body.json?lastModified={ts}` e retorna `changed`, `body`, `lastModified` e, opcionalmente, `ads`; página ainda inexistente pode ter `body: null`.
- A publicação usa POST `/{path}` com formulário URL-encoded contendo `text`, `lastModified` e `force`. Timestamp desatualizado com `force=false` resulta em HTTP 400 `update-timestamp-mismatch`; `force=true` sobrescreve. O menu de subpáginas é `GET /{path}.menu.json`; o limite pode retornar `nesting-limit-reached`.
- O cliente web consulta a cada 5.000 ms enquanto a aba está visível e o textarea não está sujo. Digitação do estudante muda o fluxo para `save()`, com potencial de sobrescrita ou conflito.
- Não existe API pública oficial documentada nem Terms of Service formal separado identificados na verificação. A Content Policy menciona CAPTCHA para impedir bots de editar mais de algumas páginas. A página pública pode ser lida, editada e apagada por quem conhece a URL; não há histórico/recuperação. IPs e URLs são registrados em log; Google Analytics e AdSense coletam URLs no navegador.
- Verificação direta nos registros oficiais feita por Clark (T001): **0 extensões para “dontpad” no VS Code Marketplace, 0 no Open VSX e pacote “dontpad” ausente no PyPI**. Isso descreve o resultado da consulta, não prova inexistência de qualquer integração não listada nesses registros.
- Projetos open source mapeados por Clark: `abnerfs/dontpad-api` (MIT, 2023-07-09; legado `dontpad.com`), `publi0/dontpad-storage` (sem licença, 2024-02-02; usa `api.dontpad.com`), `GabrielDuarteMG/DontpadJs` (Apache-2.0, 2019), `luccaportes/dontgo` (MIT, 2018), `GuilhermeFreire/dontpad` (2018) e `nettoclaudio/dontpad-cli` (2017). Esses projetos não constituem API oficial nem evidência de autorização do serviço.
- Evidência de WAF/Cloudflare: requisições com User-Agent genérico `Python-urllib/3.14` receberam HTTP 403 Forbidden. A extensão deverá usar User-Agent honesto e identificável, e validar sua aceitação sem tentar contornar bloqueios.
- Wrappers não oficiais pesquisados usam historicamente endpoints antigos e relatam 429/Cloudflare sob uso intenso. Clones exigem infraestrutura própria, fora do MVP.

Detalhamento rastreável: [`../research/dontpad-integration.md`](../research/dontpad-integration.md) e [`../research/dontpad-limitations.md`](../research/dontpad-limitations.md).

## 5. Síntese dos resultados da PoC

O registro detalhado está em [`poc-evidence.md`](poc-evidence.md); a implementação de referência está em `poc/dontpad-client.ts`.

- Testes unitários mockados: **16/16 PASS**.
- Execução live controlada: preparação aprovada e **10/10 cenários PASS** (a–i, com h dividido entre 16 KiB e 64 KiB); são 11 itens aprovados contando a preparação.
- Na execução protocolada: 24 requisições reais, com intervalos entre inícios de pelo menos 5.500 ms; média de latência observada de 452,5 ms; nenhum HTTP 429 na primeira página exclusiva.
- Payloads controlados de 16 KiB e 64 KiB passaram em comparação exata e SHA-256. A PoC também verificou conflito de timestamp, `force=true`, conteúdo vazio e limpeza final.
- Teste adicional em segunda página distinta, cerca de dois minutos depois e a partir do mesmo IP: HTTP 429 (`rate_limited`). A PoC suspende o envio sem bypass.

O resultado adicional é determinante: o teste bem-sucedido de uma página não sustenta uma afirmação de suporte a múltiplas páginas. A média de latência é uma medição de execução controlada, não SLA.

## 6. Matriz completa de riscos pós-PoC

Os status abaixo refletem somente a evidência documentada nesta Fase 0. “Aberto” significa que a PoC não elimina o risco; as mitigações são condições concretas para o MVP, não alegações de que já foram implementadas ou validadas.

| ID | Risco (PRD §26) | Status pós-PoC | Mitigação concreta / condição para o MVP |
|---|---|---|---|
| R001 | Ausência de API oficial estável | **Confirmado**: a pesquisa não identificou API pública oficial documentada; a PoC validou os endpoints observados, sem garantia de estabilidade. | Manter Dontpad isolado em adaptador substituível; validar formato e respostas em testes de contrato; suspender publicação e sinalizar incompatibilidade diante de mudança inesperada. |
| R002 | Rate limit incompatível | **Confirmado e material**: houve HTTP 429 (`rate_limited`) ao testar uma segunda página distinta, cerca de dois minutos após a primeira, no mesmo IP. | Limitar o MVP a uma página exclusiva por sessão; intervalo recomendado ≥10 s e nunca <5,5 s; em 429 suspender envios, respeitar eventual `Retry-After` e não contornar bloqueios nem repetir em loop. Reavaliar o Go/No-Go antes de ampliar o uso. |
| R003 | Mudança no protocolo do Dontpad | **Aberto**: os endpoints atuais funcionaram na PoC, mas não há garantia de compatibilidade futura. | Cobrir método, campos, codificação e respostas conhecidas com testes de contrato; validar antes de publicar; tratar resposta/protocolo desconhecido como erro bloqueante, sem retry cego. |
| R004 | Vazamento de credenciais | **Aberto; não validado pela PoC de integração**: teste de publicação não comprova eficácia de proteções do futuro MVP. | Antes de cada envio, bloquear nomes/caminhos sensíveis e executar scanner de segredos; exigir seleção e consentimento explícitos; não registrar conteúdo, tokens ou valores detectados; cobrir os casos críticos de segurança antes da release. |
| R005 | Alteração remota por terceiros | **Confirmado como possibilidade**: quem conhece a URL pode editar ou apagar a página; não há histórico/recuperação identificado. | Avisar que o destino é público e editável; manter fluxo unidirecional; nunca confiar nem executar conteúdo remoto; reler e detectar conflito antes de sobrescrever. |
| R006 | Falha de conectividade | **Parcialmente coberto**: a PoC classifica erros e tem testes mockados, mas isso não demonstra resiliência do MVP em todas as redes. | Operar de forma assíncrona; manter apenas a versão mais recente pendente; usar timeout e retry limitado com backoff apenas para erros transitórios permitidos; não bloquear o editor e permitir pausa/encerramento. |
| R007 | Sobrescrita acidental | **Confirmado**: timestamp desatualizado com `force=false` é rejeitado; `force=true` sobrescreve o conteúdo remoto. | Usar `force=false` por padrão; em conflito, reler estado e pedir confirmação explícita antes de qualquer sobrescrita; nunca apresentar publicação como confirmada sem verificação compatível. |
| R008 | Consumo excessivo de recursos | **Aberto**: não houve medição de memória ou recursos da extensão, que ainda não foi implementada. | Debounce e intervalo mínimo; no máximo uma requisição ativa e uma atualização mais recente na fila; operações assíncronas com timeout/cancelamento; medir memória e responsividade nos testes do MVP. |
| R009 | Conflito entre agentes | **Não exercitado pela PoC; risco de processo permanece aberto**. | Atribuir propriedade/escopo por arquivo e tarefa, acordar contratos antes de paralelizar e executar integração e revisão independente antes de aceitar mudanças críticas. |
| R010 | Incompatibilidade entre sistemas | **Aberto**: execução documentada em Pop!_OS não comprova compatibilidade Windows/macOS. | Adicionar testes de build e integração em Ubuntu, Windows e macOS na CI; validar empacotamento e APIs suportadas antes da release. |
| R011 | Falsos negativos do scanner | **Aberto; scanner ainda não foi validado**: nenhuma PoC de protocolo comprova detecção de todos os segredos. | Tratar scanner como defesa complementar; bloquear arquivos sensíveis independentemente do scanner; exigir seleção explícita, consentimento e aviso para não publicar credenciais; testar padrões críticos e declarar que a detecção não é garantia. |
| R012 | Falsos positivos do scanner | **Aberto; scanner ainda não foi validado**. | Refinar regras com fixtures benignas e sensíveis; informar a categoria sem reproduzir o valor detectado; manter publicação bloqueada até correção, sem opção de ignorar no MVP. |
| R013 | Descontinuação do Dontpad | **Aberto**: a PoC comprova apenas o funcionamento observado nesta data. | Manter o núcleo independente do provedor e o adaptador substituível; documentar dependência e procedimento de suspensão; não migrar para outro serviço sem aprovação do proprietário. |
| R014 | Página dos alunos não atualizar automaticamente | **Parcialmente conhecido**: o cliente web consulta a cada 5 s enquanto a aba está visível e o textarea não está sujo; edição do estudante altera o fluxo e pode gerar conflito. | Documentar atraso e condição de visibilidade; validar atualização em navegadores distintos e com aba em segundo plano; nunca prometer tempo real e sinalizar conflito sem sobrescrever silenciosamente. |
| R015 | Automação incompatível com regras do serviço | **Não resolvido**: não foi identificado Terms of Service formal separado; a Content Policy menciona CAPTCHA para impedir bots de editar várias páginas. A PoC não contornou bloqueios, mas isso não equivale a autorização. | Consultar o mantenedor (`dontpad@jux.house`) antes de distribuição; não automatizar CAPTCHA/Turnstile nem evadir limites; obter confirmação aplicável ou interromper o MVP/publicação conforme o resultado. |
| R016 | Duas sessões publicando no mesmo destino | **Aberto; não testado**: a PoC não estabelece coordenação entre sessões concorrentes. | Exigir destino exclusivo por professor/sessão, explicar o risco de sobrescrita e validar `lastModified` antes de publicar; conflito deve pausar e pedir ação, nunca forçar silenciosamente. |
| R017 | Alunos utilizarem código remoto adulterado | **Confirmado como risco**: a página é editável por quem conhece a URL e não há histórico/recuperação identificado. | Avisar professores e alunos para tratar o conteúdo remoto como não confiável; manter a extensão unidirecional, sem importar nem executar conteúdo remoto; orientar conferência da fonte antes de reutilizar código. |

Fatos transversais da PoC: 16/16 testes unitários mockados PASS; cenários live documentados PASS; média de latência observada de 452,5 ms; 0 HTTP 429 na primeira página exclusiva e 429 confirmado no teste adicional da segunda página. Esses dados não substituem validação de segurança, multiplataforma, escala ou autorização do serviço.

## 7. Decisão recomendada: GO CONDICIONAL para MVP v0.1.0

### Justificativa

A recomendação é GO condicional porque leitura/publicação, tratamento de timestamp, validação exata do conteúdo e tamanhos de 16 KiB/64 KiB passaram nos testes controlados. O cliente também demonstrou classificação de erros e suspensão diante do 429 observado. Isso é evidência suficiente para propor um MVP limitado, mas não para alegar estabilidade, escala, autorização oficial ou operação multi-página.

### Verificação item a item — critérios de aprovação do PRD §9.5

| Critério | Verificação pós-PoC | Evidência e ressalva |
|---|---|---|
| Publicação automatizada tecnicamente comprovada | **Atendido no escopo testado** | A execução live publicou e verificou os cenários registrados, com 10/10 PASS; a comprovação não demonstra operação multi-página sustentável. |
| Leitura ou verificação do conteúdo documentada | **Atendido** | A PoC documenta GET de leitura e comparação exata/SHA-256 após publicação; ver [`poc-evidence.md`](poc-evidence.md). |
| Integração respeita regras aplicáveis do serviço | **Pendente/inconclusivo** | Não foi identificado Terms of Service formal separado e a Content Policy menciona CAPTCHA para impedir edição automatizada de várias páginas. A PoC não contornou bloqueios, mas não há autorização explícita documentada; consultar o mantenedor antes de distribuição. |
| Limitações conhecidas documentadas | **Atendido** | Protocolo não oficial, 429, concorrência/sobrescrita, acesso público e ausência de histórico estão descritos neste relatório e nos documentos de pesquisa. |
| Latência aceitável para uso educacional | **Parcial/condicional** | Média de transporte observada de 452,5 ms em teste controlado é promissora, mas não houve validação em aula e o 429 na segunda página impede concluir aceitabilidade para uso mais amplo. |
| Comportamento da página dos estudantes conhecido | **Parcialmente atendido** | O cliente web consulta a cada 5 s enquanto a aba está visível e sem edição local; edição pode alterar o fluxo e gerar conflito. O comportamento está documentado, mas não comprova atualização em todos os navegadores/estados nem elimina conflitos. |
| Dados de teste sem informações pessoais ou profissionais | **Atendido conforme o registro da PoC** | Foi usada página exclusiva de teste; evidências sanitizadas não incluem URL, conteúdo publicado ou dados pessoais. Os payloads foram controlados, e a evidência não registra dados pessoais/profissionais. |

**Resultado global de §9.5: aprovação condicional, não irrestrita.** Há comprovação técnica básica, mas os itens de regras aplicáveis e latência/adequação educacional permanecem condicionados à consulta ao mantenedor, ao escopo restrito e à aprovação humana. O resultado não autoriza assumir suporte a múltiplas páginas ou escala.

### Verificação item a item — critérios de bloqueio do PRD §9.6

| Condição de bloqueio | Verificação pós-PoC | Consequência/ação |
|---|---|---|
| Dontpad proíbe a automação pretendida | **Não confirmado nem descartado**: não foi encontrada proibição formal conclusiva, mas também não há autorização explícita documentada; há menção a CAPTCHA na Content Policy. | Não declarar conformidade. Consultar o mantenedor; se a automação pretendida for proibida, **No-Go e interromper o MVP**. |
| Não existe mecanismo sustentável de publicação | **Não descartado para uso geral**: publicação funcionou em uma página exclusiva; a tentativa em segunda página recebeu 429. Sustentabilidade só é demonstrada, de forma limitada, para o cenário testado. | Restringir qualquer MVP aprovado a uma página exclusiva por sessão e frequência conservadora; se não for sustentável mesmo nesse escopo, **No-Go**. |
| Limitações do serviço são incompatíveis com uso educacional | **Risco material ainda inconclusivo**: 429 em segunda página e concorrência/edição remota podem comprometer continuidade. A primeira página isolada funcionou. | Não avançar para multi-página ou alegar escala; validar o escopo educacional pretendido e interromper se o limite observado inviabilizar a aula. |
| Integração depende de contornar bloqueios de segurança | **Não observado na PoC**: nenhum bypass foi usado; o cliente suspendeu o envio diante de 429. | Manter proibição de bypass, CAPTCHA/Turnstile e evasão de limites. Se a operação depender disso, **No-Go**. |
| Atualização das páginas não atende à finalidade proposta | **Não demonstrado como bloqueio, mas parcialmente validado**: o cliente consulta a página periodicamente quando visível e não editada; não há garantia de atualização instantânea e edição pode conflitar. | Informar o atraso e as limitações; validar no uso educacional pretendido. Se os alunos não receberem atualização útil, **No-Go** para Dontpad e apresentar alternativa, sem trocar provedor sem aprovação do proprietário. |

**Conclusão de §9.6:** nenhum critério de bloqueio foi comprovado como definitivamente ocorrido no escopo de uma página de teste, porém dois permanecem inconclusivos e o 429 torna a sustentabilidade multi-página não demonstrada. A aprovação condicional não dispensa interromper o MVP se qualquer condição de bloqueio se confirmar. Etherpad ou outro provedor é apenas alternativa a propor; sua substituição exige aprovação do proprietário.

### Condições e salvaguardas obrigatórias

O parecer independente T004-REVIEW (PRD §20.8) é **APROVAR COM CONDIÇÕES ADICIONAIS**, isto é, GO CONDICIONAL para MVP v0.1.0. As condições C1–C6 abaixo são obrigatórias e devem ser implementadas e verificadas antes de habilitar a sincronização:

1. Aprovação humana do escopo e da avaliação item a item de §9.5/§9.6, aceitando expressamente as pendências e limites registrados antes de iniciar o MVP.
2. **C1 — NAT escolar e cooldown:** pedir confirmação antes do primeiro POST; ao trocar a página-alvo, aplicar guarda/cooldown (por exemplo, 10 minutos), sem deixar a troca iniciar publicação imediatamente; incluir no onboarding aviso de que IP compartilhado (NAT escolar) pode afetar limites e gerar 429. Manter intervalo recomendado mínimo de 10 segundos, nunca inferior a 5,5 segundos, uma página exclusiva por sessão e suspensão em 429 sem retry em loop, bypass ou automação de Turnstile.
3. **C2 — Bootstrap, conflito e single-flight:** fazer GET inicial obrigatório com `lastModified=0`; se a página já contiver conteúdo, exigir confirmação antes de continuar. `force=false` é o padrão; conflito leva ao estado `CONFLICT`, apresenta ação rápida de resolução em 1 clique e não faz retry automático. Um `instructor_override` opt-in, limitado à sessão e habilitado apenas após bootstrap, pode permitir a decisão explícita do instrutor; nunca deve forçar silenciosamente. Serializar operações com mutex single-flight e normalizar `\r\n` para `\n` no dirty-check. Verificar publicação por releitura quando aplicável.
4. **C3 — Pinning e segurança:** vincular a sincronização estritamente ao `Uri`/`TextDocument` aprovado, sem seguir o foco para outro documento; aplicar denylist para nomes/caminhos sensíveis e executar Secret Scanner bloqueante antes de qualquer tráfego de rede. Não registrar conteúdo, tokens ou valores detectados.
5. **C4 — Canonicalização estrita de URL/path:** validar e canonicalizar o destino antes de construir requisições; rejeitar no path fornecido pelo usuário porta explícita, segmentos `..`, `//`, caracteres de controle e rotas/sufixos reservados (incluindo `*.json`, `validate-turnstile` e `policy-*`). Os sufixos de endpoint da API são construídos internamente somente após essa validação. Em GET e POST, usar `redirect: "error"`; não seguir redirecionamentos.
6. **C5 — Limite wire e logs:** validar o limite de 64 KiB tanto sobre o conteúdo UTF-8 quanto sobre o payload final serializado como `application/x-www-form-urlencoded`; rejeitar antes da rede se qualquer limite for excedido. Mascarar `{path}` nos logs e nunca registrar `text` nem corpo de requisição/resposta.
7. **C6 — Governança e User-Agent:** antecipar a consulta a `dontpad@jux.house` para a Fase 1, em paralelo ao desenvolvimento; essa consulta não bloqueia a geração/validação local do VSIX prevista para a Fase 6. Validar que o User-Agent honesto e identificável da extensão funciona frente ao Cloudflare, considerando o HTTP 403 observado com `Python-urllib/3.14`; diante de bloqueio, suspender e não contornar.
8. Explicar que páginas são públicas para quem conhece a URL, editáveis/apagáveis por terceiros e não têm histórico/recuperação. Minimizar o envio de dados e não tratar a integração como canal para conteúdo confidencial ou dados pessoais.
9. Manter o provider substituível, limitar o MVP a uma página exclusiva por sessão e não apresentar a integração como oficial ou garantida.

## 8. Próximos passos — aguardando aprovação humana

1. Aprovar ou rejeitar formalmente o GO condicional para MVP v0.1.0.
2. Na Fase 1, iniciar em paralelo a consulta ao mantenedor (`dontpad@jux.house`) sobre regras aplicáveis e validar que o limite observado é compatível com o escopo educacional pretendido; essa consulta não bloqueia a geração/validação local do VSIX prevista para a Fase 6. Se qualquer bloqueio de §9.6 se confirmar, interromper e apresentar alternativas para aprovação do proprietário.
3. Se aprovado, iniciar o MVP mantendo o provider isolado e implementando as condições e salvaguardas deste relatório e da ADR [`../adr/0001-dontpad-integration.md`](../adr/0001-dontpad-integration.md).
4. Antes de distribuição no Marketplace, consultar o mantenedor e reavaliar política, privacidade e comportamento de rate limit.
