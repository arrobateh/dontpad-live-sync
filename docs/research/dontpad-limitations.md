# Limitações e salvaguardas da integração Dontpad

**Verificação:** 30/11/2026. A API e o comportamento descritos são observações empíricas; não há contrato público oficial documentado.

## Limitações técnicas

1. **API não oficial/documentada.** O cliente atual do site usa `https://api.dontpad.com`; esse protocolo pode mudar sem compromisso de compatibilidade. Wrappers antigos pesquisados usam endpoints em `dontpad.com` e não devem ser tratados como referência atual.
2. **Rate limiting por páginas/uso.** A execução PoC em uma página exclusiva teve 24 requisições com início espaçado em pelo menos 5.500 ms, latência média de 452,5 ms e nenhum 429. Cerca de dois minutos depois, o teste em uma segunda página distinta, no mesmo IP, recebeu HTTP 429 (`rate_limited`). Não extrapolar o sucesso de uma página para múltiplas páginas, sessões ou usuários.
3. **Turnstile não é estratégia de recuperação.** A política oficial menciona CAPTCHA contra bots de spam. O `session-token` só foi observado após resolução de Turnstile em situação de HTTP 429. O produto deve suspender envio em 429, sem automatizar resolução, rotação de identidade ou qualquer bypass.
4. **Concorrência com estudantes.** Qualquer pessoa que conheça a URL pode ler, editar ou apagar o conteúdo. O navegador atual também salva edições do textarea; isso pode sobrescrever conteúdo ou gerar conflito de timestamp durante a aula.
5. **Sem controle remoto de somente leitura.** A integração pode oferecer uma opção local que impeça suas próprias publicações, mas não consegue tornar a página Dontpad somente leitura para estudantes ou terceiros. A API observada inclui um endpoint de publicação.
6. **Sem histórico/recuperação no serviço.** A política informa que não há histórico nem recuperação de versões. Uma publicação ou edição indevida pode não ser reversível pelo próprio Dontpad.
7. **Conflitos são parte do protocolo.** Com `force=false`, timestamp desatualizado resulta em HTTP 400 com `update-timestamp-mismatch`; `force=true` sobrescreve. Forçar sem confirmação pode destruir uma edição concorrente.
8. **Limites de produto e operação.** O endpoint de menu pode responder `nesting-limit-reached`. A PoC aplica limite local padrão de 65.536 bytes e timeout de 10.000 ms; esses valores não são limites oficiais do serviço. Os payloads de 16 KiB e 64 KiB foram verificados na PoC, mas isso não estabelece capacidade irrestrita.
9. **Latência variável.** A média da execução live foi 452,5 ms, em amostra controlada pequena; não é SLA nem garantia de latência.

## Políticas e privacidade

As páginas oficiais `https://dontpad.com/policy-content` e `https://dontpad.com/policy-privacy`, verificadas em 30/11/2026 e atualizadas em 2023-02-14, são as referências consultadas. Não foi identificada API pública oficial documentada nem Terms of Service formal separado; há Content Policy, Privacy Policy, Cookie Policy e Refund Policy.

A Content Policy informa em Spam Protection: “Captcha is employed to prevent spam bots from editing more than a few pages.” Não há proibição explícita a clientes educacionais automatizados, mas esse trecho, somado ao 429 observado ao editar uma segunda página, constitui um limite operacional e de política que precisa ser respeitado.

As políticas informam ainda que páginas públicas podem ser lidas, editadas e apagadas por quem conhece a URL; não há histórico nem recuperação de versões; IPs e URLs são registrados em log; Google Analytics e AdSense coletam URLs no navegador. Portanto, não usar páginas públicas para material confidencial ou dados pessoais e deixar claro aos usuários que o acesso à URL permite alteração.

## Salvaguardas mínimas

- Usar uma página exclusiva por sessão de sincronização; não assumir que várias páginas são suportadas pelo mesmo IP.
- Adotar intervalo mínimo recomendado de 10 segundos entre requisições de sincronização; nunca usar intervalo inferior a 5,5 segundos. O teste de 5,5 segundos não impediu o 429 na segunda página.
- Ao receber HTTP 429, suspender imediatamente publicações, sinalizar a condição e exigir decisão/retomada humana; não fazer retry em loop nem contornar Turnstile.
- Manter `force=false` como padrão. Só permitir `force=true` após confirmação explícita ou após releitura que estabeleça `lastModified` consistente com a versão que se pretende publicar; exibir claramente o risco de sobrescrita.
- Fazer releitura/verificação após publicar e preservar localmente o texto do usuário em caso de falha ou conflito, sem alegar que o serviço fornece recuperação.
- Oferecer modo local de somente leitura para evitar que o plugin publique, deixando explícito que ele não impede edições feitas por outras pessoas no site.
- Solicitar autorização/esclarecimento ao mantenedor antes de eventual publicação no VS Code Marketplace. Contato indicado: `dontpad@jux.house`.

## Referências internas

- [`dontpad-integration.md`](dontpad-integration.md) — endpoints, formatos e fluxo do navegador.
- [`../reports/poc-evidence.md`](../reports/poc-evidence.md) — métricas agregadas e cenários da PoC, sem slug, URL, conteúdo ou hashes.
