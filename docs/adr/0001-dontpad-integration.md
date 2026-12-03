# ADR-0001 — Integração com Dontpad

- **Status:** Aceita (GO condicional aprovado em 03/12/2026)
- **Data:** 30/11/2026
- **Decisores:** aprovação humana pendente.

## Contexto

A Fase 0 verificou que o cliente web atual lê e publica por `https://api.dontpad.com`, não pelos endpoints antigos em `dontpad.com`. Não existe API pública oficial documentada. A leitura retorna `changed`, `body`, `lastModified` e, opcionalmente, `ads`; a publicação usa formulário URL-encoded com `text`, `lastModified` e `force`. Timestamp desatualizado com `force=false` resulta em HTTP 400. O serviço também impõe limitação de frequência: a PoC passou numa página exclusiva, mas uma segunda página distinta, cerca de dois minutos depois e a partir do mesmo IP, recebeu HTTP 429.

A PoC demonstrou leitura, publicação, conflito, sobrescrita forçada, conteúdos UTF-8/indentados e payloads de até 64 KiB nos testes executados. Isso valida o fluxo técnico básico, mas não garante disponibilidade, suporte a múltiplas páginas, estabilidade futura do protocolo ou autorização comercial.

A pesquisa direta de Clark (T001) encontrou 0 extensões para “dontpad” no VS Code Marketplace e 0 no Open VSX, além da ausência do pacote “dontpad” no PyPI. Foram mapeados `abnerfs/dontpad-api` (MIT, 2023-07-09; legado `dontpad.com`), `publi0/dontpad-storage` (sem licença, 2024-02-02; usa `api.dontpad.com`), `GabrielDuarteMG/DontpadJs` (Apache-2.0, 2019), `luccaportes/dontgo` (MIT, 2018), `GuilhermeFreire/dontpad` (2018) e `nettoclaudio/dontpad-cli` (2017). São referências não oficiais, não uma garantia de compatibilidade ou permissão. Também foi observado HTTP 403 Forbidden pelo WAF/Cloudflare para User-Agent genérico `Python-urllib/3.14`.

O parecer independente do Dev Senior (T004-REVIEW, PRD §20.8) é **APROVAR COM CONDIÇÕES ADICIONAIS**, mantendo o **GO CONDICIONAL para MVP v0.1.0**. As condições C1–C6 a seguir são obrigatórias, além dos limites operacionais já definidos.

## Decisão

Adotar um `PublishingProvider` substituível, com implementação inicial experimental para o protocolo observado do Dontpad, somente para MVP v0.1.0 sob as salvaguardas obrigatórias desta ADR. Não apresentar a integração como oficial ou garantida.

A decisão é **GO CONDICIONAL**, não autorização para publicar o produto ou para operar sem limites. A implementação deve preferir falhar em segurança a contornar 429, conflito ou CAPTCHA. Manter o provider isolado permite suspender a integração ou substituí-la sem acoplar o restante do MVP ao protocolo externo.

## Alternativas consideradas

1. **Usar o protocolo atual de `api.dontpad.com` por meio de provider isolado — escolhida.** É o fluxo empiricamente observado no cliente web e exercitado pela PoC; ainda carrega riscos de API não oficial, rate limiting e mudanças sem aviso.
2. **Usar endpoints antigos em `dontpad.com` de wrappers não oficiais — rejeitada.** Os wrappers pesquisados são historicamente baseados em endpoints antigos e relatam bloqueios 429/Cloudflare em uso intenso.
3. **Construir/usar um clone com infraestrutura própria — fora do escopo do MVP.** Clones pesquisados confirmam a demanda, mas exigem infraestrutura própria.
4. **Não integrar Dontpad — alternativa de contingência.** Deve ser escolhida se as condições de segurança, autorização ou viabilidade operacional não forem satisfeitas.

## Contrato refinado de `PublishingProvider`

Contrato proposto para o domínio do MVP; não representa uma interface já implementada no produto:

```ts
interface PublishingProvider {
  read(target: Target, options?: RequestOptions): Promise<ReadResult>;
  publish(target: Target, content: string, options: PublishOptions): Promise<PublishResult>;
  verify?(target: Target, expectedContent: string): Promise<VerifyResult>;
}
```

Semântica mínima:

- `Target` deve ser validado e convertido em destino permitido antes de qualquer requisição; no provider Dontpad, somente HTTPS em `dontpad.com`/`www.dontpad.com`, sem credenciais, qualquer porta explícita, query ou fragmento. A canonicalização do path fornecido pelo usuário rejeita `..`, `//`, caracteres de controle e rotas/sufixos reservados (`*.json`, `validate-turnstile`, `policy-*`); os sufixos de endpoint da API são construídos internamente somente após essa validação. GET e POST usam `redirect: "error"`.
- `ReadResult` contém conteúdo normalizado (página inexistente `body: null` torna-se string vazia), `lastModified`, `changed` e metadados disponíveis. `PublishResult` devolve o timestamp retornado e métricas técnicas úteis sem registrar conteúdo sensível.
- `PublishOptions` carrega `lastModified`, `force` explicitamente, timeout, cancelamento e limite local de bytes. `force` deve ser `false` por padrão. O limite de 64 KiB deve ser validado sobre o conteúdo UTF-8 e sobre o payload serializado `application/x-www-form-urlencoded`; exceder qualquer limite bloqueia a requisição.
- Erros devem ser tipados e distinguíveis: `rate_limited`, `timestamp_mismatch`, `nesting_limit`, erros HTTP/servidor, rede, timeout e resposta inválida. Nunca converter erro em sucesso silencioso.
- Em conflito, reler e pedir resolução; não repetir com `force=true` automaticamente. A força só pode ser usada após confirmação explícita do usuário ou releitura que estabeleça `lastModified` consistente com o conteúdo/estado aprovado para publicação. O estado visível é `CONFLICT`, com ação rápida de resolução em 1 clique e sem retry automático; `instructor_override` é opt-in, limitado à sessão e disponível apenas após bootstrap.
- O bootstrap é um GET obrigatório com `lastModified=0`; se a página já contiver conteúdo, exigir confirmação antes de prosseguir. Usar mutex single-flight para serializar operações e normalizar `\r\n` para `\n` no dirty-check.
- Fixar a sincronização estritamente ao `Uri`/`TextDocument` aprovado. Aplicar denylist de nomes/caminhos sensíveis e Secret Scanner bloqueante antes de qualquer tráfego de rede.
- Em HTTP 429, suspender publicação imediatamente e sem bypass; não repetir automaticamente até uma decisão explícita de retomada. Não automatizar Turnstile.
- Mascarar `{path}` nos logs e nunca registrar `text` nem corpo de requisição/resposta, tokens ou valores detectados.
- `verify`, quando usado, compara conteúdo exato após releitura; falha de verificação deve ser comunicada e não apagada por retry forçado.

## Parâmetros operacionais recomendados pós-PoC

- **Intervalo:** mínimo recomendado de 10 segundos entre requisições de sincronização; nunca inferior a 5,5 segundos. O teste com 5,5 segundos em uma página não preveniu HTTP 429 em uma segunda página.
- **Escopo:** uma página exclusiva por sessão de sincronização. Não suportar implicitamente múltiplas páginas por sessão/IP.
- **429:** suspensão imediata da publicação, sem retry em loop, sem bypass e sem automação do CAPTCHA.
- **`force=true`:** somente após confirmação explícita ou releitura que confirme `lastModified` consistente com a versão que se pretende publicar. Padrão é `force=false`.
- **Payload/timeout locais da PoC:** 65.536 bytes e 10.000 ms são valores de referência do cliente PoC, não limites nem garantias do Dontpad. O escopo do MVP deve definir e validar limites próprios antes de ampliá-los.

## Consequências

### Positivas

- Provider substituível reduz acoplamento ao protocolo não oficial.
- PoC demonstrou caminho funcional de leitura/publicação e detecção de conflito em cenários controlados.
- Verificação de conteúdo, limites e erros tipados permitem comportamento conservador.

### Negativas e riscos residuais

- O protocolo pode mudar sem aviso e não tem contrato oficial documentado.
- O 429 observado ao acessar segunda página limita a escala e bloqueia qualquer promessa de sync multi-página.
- Qualquer pessoa com a URL pode editar/apagar; não há histórico nem recuperação de versões.
- O browser do estudante salva digitação, tornando conflitos e sobrescrita possíveis durante a aula.
- Latência média da PoC (452,5 ms) é apenas medida de uma execução controlada, sem SLA.
- Políticas, privacidade e eventual autorização para distribuição precisam de validação humana; contato indicado para consulta: `dontpad@jux.house`.

## Evidência e critério para prosseguir

O relatório [`../reports/poc-evidence.md`](../reports/poc-evidence.md) documenta 16/16 testes unitários mockados e preparação mais 10/10 cenários live aprovados (11 itens contando a preparação), 24 requisições, intervalo mínimo configurado de 5.500 ms, latência média de 452,5 ms e 0 HTTP 429 na primeira página. O teste adicional em segunda página recebeu HTTP 429. Os payloads de 16 KiB e 64 KiB tiveram comparação exata e SHA-256 confirmados.

A PoC sustenta um GO técnico condicional para um MVP restrito, não um GO irrestrito: o 429 confirma um limite que precisa ser incorporado, e não superado por bypass. Não há neste conjunto documental a definição dos critérios numerados 9.5; portanto, esta ADR não afirma conformidade literal com eles. A aprovação humana deve confirmar que o critério 9.5 corresponde ao escopo limitado e às salvaguardas acima antes do início do MVP.

## Condições para início do MVP

1. Aprovação humana do GO condicional e confirmação formal dos critérios de aceite aplicáveis, inclusive o critério 9.5.
2. Manter provider isolado e rótulo claro de integração não oficial/experimental.
3. **C1 — NAT escolar e cooldown:** confirmação antes do primeiro POST; guarda/cooldown (por exemplo, 10 minutos) ao trocar a página-alvo; aviso no onboarding de que IP compartilhado (NAT escolar) pode afetar limites e gerar 429. Manter uma página exclusiva por sessão, intervalo recomendado mínimo de 10 segundos (nunca abaixo de 5,5 segundos) e suspensão imediata em 429 sem retry em loop ou bypass.
4. **C2 — Bootstrap, conflito e single-flight:** GET inicial obrigatório com `lastModified=0`, com confirmação caso a página já tenha conteúdo; `force=false` como padrão; estado `CONFLICT` com ação rápida de resolução em 1 clique e sem retry automático; `instructor_override` opt-in apenas por sessão e após bootstrap. Aplicar mutex single-flight e normalizar `\r\n` para `\n` no dirty-check.
5. **C3 — Pinning e segurança:** pinning estrito ao `Uri`/`TextDocument` aprovado; denylist sensível e Secret Scanner bloqueante antes da rede.
6. **C4 — Canonicalização e redirecionamentos:** rejeitar qualquer porta explícita, `..`, `//`, caracteres de controle e rotas/sufixos reservados (`*.json`, `validate-turnstile`, `policy-*`). GET e POST devem manter `redirect: "error"`.
7. **C5 — Limite serializado e logs:** validar tanto o conteúdo UTF-8 quanto o payload URL-encoded serializado no limite de 64 KiB; mascarar `{path}` e jamais registrar `text` ou qualquer body.
8. **C6 — Governança e User-Agent:** iniciar consulta a `dontpad@jux.house` na Fase 1 em paralelo, sem bloquear a geração/validação local do VSIX da Fase 6. Validar o User-Agent honesto e identificável da extensão frente ao Cloudflare, considerando o 403 observado com `Python-urllib/3.14`; diante de bloqueio, suspender sem contornar.
9. Documentar que a URL é pública para quem a conhece, pode ser editada/apagada por terceiros e não há histórico/recuperação; explicar também a coleta de URLs/IPs. Minimizar dados e não tratar a integração como canal para conteúdo confidencial ou dados pessoais.
