# PRD — Dontpad Live Sync

**Product Requirements Document**

| Identificação | Informação |
|---|---|
| Projeto | Dontpad Live Sync |
| Repositório sugerido | dontpad-live-sync |
| Versão do documento | 1.0.0 |
| Data | 30/11/2026 |
| Status | Proposta para desenvolvimento |
| Categoria | Developer Tools / EdTech |
| Licença | MIT |
| Plataforma inicial | Visual Studio Code |
| Modelo de desenvolvimento | Open Source |
| Metodologia | Desenvolvimento orientado a agentes de IA |

---

# 1. Visão geral

## 1.1. Contextualização

Durante aulas de programação, ciência de dados e engenharia de dados, professores frequentemente precisam compartilhar trechos de código com os alunos.

Esse compartilhamento normalmente ocorre de forma manual, utilizando ferramentas como Dontpad, mensagens instantâneas, repositórios Git ou documentos compartilhados.

A necessidade constante de copiar e colar códigos interrompe o fluxo da aula, gera versões desatualizadas e dificulta o acompanhamento pelos estudantes.

O Dontpad Live Sync surge como uma extensão para ambientes de desenvolvimento integrado (IDEs), permitindo a sincronização automática do conteúdo de um editor de código com uma página do Dontpad.

## 1.2. Visão do produto

Permitir que professores compartilhem códigos durante aulas de programação de maneira automática, transparente, segura e acessível, sem exigir ferramentas adicionais dos alunos.

## 1.3. Proposta de valor

O professor programa normalmente em sua IDE enquanto os alunos acompanham o conteúdo pelo navegador.

O produto deve eliminar a necessidade de copiar e colar códigos manualmente durante as aulas.

## 1.4. Princípios

- Simplicidade.
- Acessibilidade.
- Privacidade por padrão.
- Baixo consumo de recursos.
- Gratuidade.
- Código aberto.
- Independência de linguagem de programação.
- Facilidade de instalação.
- Baixo acoplamento entre componentes.
- Respeito aos limites dos serviços externos.

---

# 2. Objetivos

## 2.1. Objetivo principal

Desenvolver uma extensão capaz de sincronizar automaticamente o conteúdo de um documento selecionado no VS Code com uma página do Dontpad.

## 2.2. Objetivos secundários

- Reduzir interrupções durante aulas práticas.
- Facilitar o acesso dos estudantes ao código.
- Permitir o acompanhamento de alterações sem necessidade de salvamento.
- Garantir que o professor mantenha controle sobre os arquivos compartilhados.
- Minimizar o risco de exposição acidental de credenciais.
- Criar uma arquitetura extensível para outros provedores.
- Disponibilizar uma solução gratuita para instituições de ensino.
- Estabelecer uma base reutilizável para futuras extensões JetBrains.

## 2.3. Indicadores de sucesso

| Indicador | Meta inicial |
|---|---|
| Tempo de configuração | Até 60 segundos |
| Sincronizações bem-sucedidas | ≥ 99%, quando o provedor estiver operacional e dentro dos limites permitidos |
| Latência de publicação | Até 15 segundos em condições normais, condicionada à PoC |
| Arquivos não autorizados publicados | Zero |
| Requisições com transmissão desativada | Zero |
| Consumo de memória adicional | Meta preliminar de até 50 MB |
| Cobertura do núcleo da aplicação | ≥ 85% |
| Cobertura de cenários críticos de segurança | 100% dos cenários definidos |
| Validação educacional | Pelo menos uma aula real |

---

# 3. Público-alvo

## 3.1. Público primário

- Professores de programação.
- Instrutores de ciência de dados.
- Instrutores de engenharia de dados.
- Professores de cursos técnicos.
- Professores universitários.
- Instrutores de bootcamps.
- Mentores de tecnologia.

## 3.2. Público secundário

- Estudantes de programação.
- Desenvolvedores que realizam apresentações técnicas.
- Palestrantes.
- Criadores de conteúdo educacional.
- Equipes que realizam demonstrações de código.

## 3.3. Personas

### Persona A — Professor

Utiliza o VS Code para demonstrar códigos durante aulas práticas.

Necessidades:

- Compartilhar código automaticamente.
- Não interromper a explicação.
- Controlar quando a transmissão começa e termina.
- Compartilhar um endereço simples com os alunos.
- Evitar exposição de informações pessoais.

### Persona B — Estudante

Acompanha aulas utilizando computador, tablet ou celular.

Necessidades:

- Acessar o código pelo navegador.
- Acompanhar atualizações.
- Copiar trechos de código.
- Não precisar instalar extensões.
- Não precisar criar uma conta adicional.

### Persona C — Mantenedor

Desenvolvedor responsável pela evolução do projeto open source.

Necessidades:

- Arquitetura documentada.
- Código testável.
- Facilidade de manutenção.
- Integrações desacopladas.
- Processo automatizado de validação.

---

# 4. Escopo do produto

## 4.1. Escopo do MVP — v0.1.0

- Extensão para VS Code Desktop.
- Integração com Dontpad.
- Configuração da página de destino.
- Compartilhamento de um documento de texto por sessão.
- Sincronização automática.
- Sincronização manual.
- Captura de alterações não salvas.
- Pausa e retomada.
- Encerramento da transmissão.
- Indicador na barra de status.
- Proteção contra compartilhamento indevido.
- Controle de frequência das requisições.
- Tratamento de falhas de comunicação.
- Logs locais sanitizados.
- Internacionalização em português e inglês.
- Testes automatizados.
- Distribuição via arquivo VSIX.

## 4.2. Escopo pós-MVP

- Publicação no VS Code Marketplace.
- Compartilhamento de múltiplos arquivos.
- Integração com Jupyter Notebook.
- Suporte a ambientes remotos.
- Suporte ao IntelliJ IDEA.
- Suporte ao PyCharm.
- Integração com outros provedores.
- Histórico de sessões.
- Compartilhamento de trechos selecionados.
- Perfis de configuração por disciplina.

## 4.3. Fora do escopo inicial

- Backend próprio.
- Banco de dados.
- Autenticação própria.
- Aplicativo mobile.
- Aplicação web própria.
- Execução remota de código.
- Edição colaborativa bidirecional.
- Compartilhamento de terminal.
- Compartilhamento de tela.
- Integração com inteligência artificial em tempo de execução.
- Monetização.
- Coleta de telemetria.
- Sincronização de diretórios completos.

---

# 5. Jornada do usuário

## 5.1. Instalação

O professor instala a extensão por meio do Marketplace, quando disponível, ou utilizando um arquivo VSIX.

Após a instalação, nenhuma transmissão deverá ser iniciada automaticamente.

## 5.2. Configuração

O professor deverá:

1. Abrir um arquivo de código.
2. Acionar o comando de início de compartilhamento.
3. Informar a URL da página do Dontpad.
4. Confirmar o arquivo que será compartilhado.
5. Concordar com o aviso de publicação pública e possível sobrescrita.
6. Iniciar a sessão.
7. Compartilhar o endereço com os estudantes.

## 5.3. Durante a aula

A extensão deverá:

1. Detectar alterações no documento autorizado.
2. Validar o conteúdo.
3. Aguardar o intervalo de sincronização.
4. Enviar o conteúdo atualizado.
5. Atualizar o indicador visual.
6. Repetir o processo enquanto a sessão estiver ativa.

## 5.4. Encerramento

Ao terminar a aula, o professor poderá encerrar a transmissão.

Nenhuma nova alteração deverá ser enviada após o encerramento. O conteúdo anteriormente publicado permanecerá no Dontpad.

A extensão não apagará automaticamente a página remota.

---

# 6. Requisitos funcionais

| ID | Requisito | Prioridade |
|---|---|---|
| RF-001 | Configurar URL de destino | P0 |
| RF-002 | Iniciar transmissão explicitamente | P0 |
| RF-003 | Encerrar transmissão | P0 |
| RF-004 | Pausar transmissão | P0 |
| RF-005 | Retomar transmissão | P0 |
| RF-006 | Selecionar documento autorizado | P0 |
| RF-007 | Capturar alterações não salvas | P0 |
| RF-008 | Sincronizar conteúdo automaticamente | P0 |
| RF-009 | Sincronizar conteúdo manualmente | P0 |
| RF-010 | Configurar intervalo de envio | P0 |
| RF-011 | Exibir estado da transmissão | P0 |
| RF-012 | Copiar endereço da página | P0 |
| RF-013 | Abrir página no navegador | P1 |
| RF-014 | Bloquear arquivos sensíveis | P0 |
| RF-015 | Detectar possíveis segredos | P0 |
| RF-016 | Tratar falhas de rede | P0 |
| RF-017 | Respeitar rate limits | P0 |
| RF-018 | Exibir informações de diagnóstico | P1 |
| RF-019 | Evitar envios duplicados | P0 |
| RF-020 | Restaurar configurações não sensíveis | P1 |
| RF-021 | Internacionalizar interface | P1 |
| RF-022 | Validar URL do provedor | P0 |
| RF-023 | Alertar sobre publicação pública | P0 |
| RF-024 | Selecionar explicitamente outro arquivo | P0 |
| RF-025 | Limitar tamanho do conteúdo | P0 |
| RF-026 | Confirmar possível sobrescrita remota | P0 |
| RF-027 | Verificar resultado da publicação quando tecnicamente possível | P0 |
| RF-028 | Descartar atualizações pendentes ao encerrar | P0 |
| RF-029 | Bloquear transmissão em workspace não confiável | P0 |

### Classificação

- P0: obrigatório para o MVP.
- P1: desejável para a primeira versão.
- P2: melhoria futura.

---

# 7. Regras de negócio

## RN-001 — Consentimento explícito

Nenhuma transmissão poderá ocorrer sem autorização explícita do professor.

## RN-002 — Documento autorizado

Somente o documento escolhido durante a sessão poderá ser transmitido.

A extensão deverá identificar o documento por sua URI, e não apenas pelo nome.

## RN-003 — Troca de abas

A alteração da aba ativa não deverá modificar automaticamente o documento compartilhado.

## RN-004 — Comunicação unidirecional

O fluxo será exclusivamente:

IDE → Dontpad.

Alterações realizadas na página do Dontpad nunca deverão modificar arquivos locais.

## RN-005 — Conteúdo integral

Cada sincronização deverá utilizar o conteúdo integral atualizado do documento, respeitando os limites do provedor.

Não deverá ser utilizado um mecanismo de captura de teclas.

## RN-006 — Frequência

A extensão não deverá realizar uma requisição a cada caractere digitado.

## RN-007 — Deduplicação

Conteúdos idênticos ao último envio confirmado não deverão ser enviados novamente, exceto em uma operação explícita de republicação devidamente confirmada.

## RN-008 — Arquivos sensíveis

Arquivos identificados como sensíveis não poderão ser compartilhados.

## RN-009 — Reinicialização

Após reinicialização da IDE, a transmissão deverá permanecer desativada.

Configurações poderão ser recuperadas, mas a sessão não deverá ser retomada automaticamente.

## RN-010 — Falhas de comunicação

Falhas não poderão bloquear a edição do código nem comprometer o funcionamento do VS Code.

## RN-011 — Limitações externas

Em caso de bloqueio ou limitação imposta pelo Dontpad, a extensão deverá respeitar a restrição.

Não será permitido utilizar proxies rotativos, contas artificiais ou mecanismos de evasão.

## RN-012 — Concorrência

Deverá existir no máximo uma requisição de publicação em andamento por sessão.

## RN-013 — Atualização mais recente

Se várias alterações ocorrerem antes do próximo envio, somente a versão mais recente deverá permanecer na fila.

## RN-014 — Encerramento seguro

Ao encerrar ou pausar a transmissão, a extensão deverá cancelar temporizadores, descartar conteúdo pendente e tentar cancelar requisições em andamento.

Uma requisição já recebida pelo servidor poderá ser concluída mesmo após o cancelamento local. Essa limitação deverá ser documentada.

## RN-015 — Sobrescrita

O professor deverá ser informado de que o conteúdo publicado poderá substituir integralmente o conteúdo existente na página escolhida.

## RN-016 — Conteúdo remoto

O conteúdo remoto não será uma fonte confiável de código para o professor.

## RN-017 — Alteração de destino

A troca da URL deverá exigir nova confirmação de publicação.

---

# 8. Requisitos não funcionais

| ID | Categoria | Requisito |
|---|---|---|
| RNF-001 | Desempenho | Não bloquear o editor |
| RNF-002 | Desempenho | Utilizar operações assíncronas |
| RNF-003 | Segurança | Utilizar HTTPS |
| RNF-004 | Segurança | Validar domínio de destino |
| RNF-005 | Privacidade | Não coletar telemetria |
| RNF-006 | Privacidade | Não registrar código-fonte nos logs |
| RNF-007 | Manutenção | Utilizar arquitetura modular |
| RNF-008 | Qualidade | TypeScript em modo strict |
| RNF-009 | Qualidade | Testes automatizados |
| RNF-010 | Portabilidade | Windows, Linux e macOS |
| RNF-011 | Acessibilidade | Operação por teclado |
| RNF-012 | Acessibilidade | Compatibilidade com leitores de tela |
| RNF-013 | Usabilidade | Indicadores compreensíveis |
| RNF-014 | Resiliência | Recuperação controlada de falhas |
| RNF-015 | Documentação | README completo |
| RNF-016 | Extensibilidade | Provedores desacoplados |
| RNF-017 | Distribuição | Empacotamento VSIX |
| RNF-018 | Compatibilidade | Utilizar APIs estáveis do VS Code |
| RNF-019 | Segurança | Não executar conteúdo compartilhado |
| RNF-020 | Segurança | Não seguir redirecionamentos para destinos não autorizados |

---

# 9. Prova de conceito obrigatória

## 9.1. Objetivo

Comprovar que a integração com o Dontpad é viável antes de iniciar o desenvolvimento completo da extensão.

A PoC é uma etapa bloqueante.

## 9.2. Atividades

O agente responsável deverá:

1. Investigar a documentação e interfaces disponíveis do Dontpad.
2. Verificar os termos de uso aplicáveis à automação.
3. Investigar projetos open source existentes.
4. Identificar o mecanismo atual de leitura.
5. Identificar o mecanismo atual de publicação.
6. Verificar formato e codificação das requisições.
7. Verificar necessidade de cookies ou tokens.
8. Testar publicação em página exclusiva criada para testes.
9. Validar sobrescrita de conteúdo.
10. Validar caracteres especiais e Unicode.
11. Investigar limites de tamanho.
12. Investigar limites de frequência sem realizar testes abusivos.
13. Verificar comportamento diante de erros HTTP.
14. Verificar como as atualizações aparecem para os estudantes no navegador.
15. Avaliar se é necessária autorização expressa do mantenedor do serviço.

## 9.3. Casos de teste

| Cenário | Resultado esperado |
|---|---|
| Publicar texto simples | Conteúdo disponível |
| Publicar código Python | Formatação preservada |
| Publicar código SQL | Formatação preservada |
| Publicar texto UTF-8 | Caracteres preservados |
| Publicar código com tabulações | Formatação preservada |
| Atualizar conteúdo existente | Página atualizada |
| Publicar conteúdo vazio | Comportamento conhecido |
| Consultar página | Resultado verificável |
| Perda de internet | Erro controlado |
| Limitação HTTP 429 | Envio suspenso |
| Falha HTTP 5xx | Falha identificada |
| Acompanhar página em outro navegador | Comportamento de atualização documentado |

## 9.4. Entregáveis

- `docs/research/dontpad-integration.md`
- `docs/research/dontpad-limitations.md`
- `docs/adr/0001-dontpad-integration.md`
- `poc/dontpad-client.ts`
- Testes da PoC.
- Relatório de viabilidade.
- Evidências sanitizadas dos testes.
- Recomendação técnica.

## 9.5. Critérios de aprovação

A PoC será aprovada somente quando:

- A publicação automatizada estiver tecnicamente comprovada.
- A leitura ou verificação do conteúdo estiver documentada.
- A integração respeitar as regras aplicáveis do serviço.
- As limitações conhecidas estiverem documentadas.
- A latência observada for aceitável para utilização educacional.
- O comportamento da página dos estudantes for conhecido.
- Os dados de teste não contiverem informações pessoais ou profissionais.

## 9.6. Critérios de bloqueio

O desenvolvimento do MVP deverá ser interrompido se:

- O Dontpad proibir a automação pretendida.
- Não existir mecanismo sustentável de publicação.
- O serviço apresentar limitações incompatíveis com o uso educacional.
- A integração depender de contornar bloqueios de segurança.
- A atualização das páginas não atender à finalidade proposta.

Nesse cenário, o orquestrador deverá apresentar os resultados e propor alternativas, como Etherpad.

Nenhuma substituição do provedor deverá ocorrer sem aprovação do proprietário do projeto.

---

# 10. Arquitetura técnica

## 10.1. Stack tecnológica

| Componente | Tecnologia |
|---|---|
| Linguagem | TypeScript |
| Runtime | Node.js do Extension Host |
| SDK | VS Code Extension API |
| Cliente HTTP | Fetch ou alternativa compatível |
| Bundler | esbuild |
| Testes unitários | Vitest |
| Testes de integração | @vscode/test-electron |
| Linter | ESLint |
| Formatador | Prettier |
| Gerenciador de pacotes | npm |
| CI/CD | GitHub Actions |
| Empacotamento | @vscode/vsce |
| Versionamento | Git |
| Licença | MIT |

A versão mínima do VS Code e as versões das dependências deverão ser definidas durante a implementação, utilizando versões estáveis e compatíveis.

## 10.2. Estilo arquitetural

Arquitetura modular inspirada em Ports and Adapters.

O domínio de sincronização não deverá depender diretamente do VS Code nem do Dontpad.

A integração com a IDE e o provedor deverão ser implementadas por meio de adaptadores.

## 10.3. Camadas

### Domain

Responsável pelas regras de negócio e entidades centrais.

Componentes:

- SyncSession.
- DocumentSnapshot.
- SyncState.
- ProviderCapabilities.
- SyncResult.

### Application

Responsável pela orquestração dos casos de uso.

Componentes:

- StartSession.
- StopSession.
- PauseSession.
- ResumeSession.
- PublishDocument.
- SyncScheduler.
- PrivacyGuard.

### Ports

Responsável pelos contratos que conectam o núcleo às dependências externas.

Componentes:

- PublishingProvider.
- DocumentSource.
- ConfigurationStore.
- Logger.
- Clock.

### Infrastructure

Responsável pelas implementações concretas.

Componentes:

- DontpadProvider.
- HttpClient.
- LocalConfiguration.
- SecretScanner.
- SanitizedLogger.

### Presentation

Responsável pela interação com o VS Code.

Componentes:

- CommandRegistry.
- DocumentListener.
- StatusBarController.
- NotificationController.
- SettingsController.

## 10.4. Contrato do provedor

Interface conceitual:

```typescript
export interface PublishingProvider {
  readonly id: string;

  validateTarget(
    target: string
  ): Promise<ValidatedTarget>;

  getCapabilities():
    Promise<ProviderCapabilities>;

  publish(
    request: PublishRequest,
    signal?: AbortSignal
  ): Promise<PublishResult>;

  verify?(
    request: VerificationRequest,
    signal?: AbortSignal
  ): Promise<VerificationResult>;
}
```

A interface deverá ser refinada conforme os resultados da PoC.

Não deverá conter detalhes de implementação exclusivos do Dontpad.

## 10.5. Fluxo interno

```text
VS Code Document Listener
           |
           v
   Session Controller
           |
           v
      Privacy Guard
           |
           v
      Sync Scheduler
           |
           v
     Publishing Port
           |
           v
     Dontpad Adapter
           |
           v
        Dontpad
```

## 10.6. Eventos do VS Code

Utilizar prioritariamente:

- `workspace.onDidChangeTextDocument`
- `workspace.onDidCloseTextDocument`
- `workspace.onDidRenameFiles`
- `workspace.onDidChangeConfiguration`
- `window.onDidChangeActiveTextEditor`
- `window.onDidChangeVisibleTextEditors`
- `commands.registerCommand`
- `window.createStatusBarItem`

O listener deverá inicialmente verificar se existe uma sessão ativa e se o documento é o autorizado.

Eventos irrelevantes deverão ser descartados imediatamente.

---

# 11. Estrutura do repositório

```text
dontpad-live-sync/
├── .github/
│   ├── workflows/
│   │   ├── ci.yml
│   │   └── release.yml
│   ├── ISSUE_TEMPLATE/
│   └── pull_request_template.md
├── .vscode/
│   ├── launch.json
│   └── tasks.json
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── ROADMAP.md
│   ├── PRIVACY.md
│   ├── TEST_PLAN.md
│   ├── adr/
│   ├── research/
│   └── reports/
├── poc/
│   ├── dontpad-client.ts
│   └── README.md
├── src/
│   ├── domain/
│   │   ├── entities/
│   │   ├── errors/
│   │   └── types/
│   ├── application/
│   │   ├── use-cases/
│   │   └── services/
│   ├── ports/
│   ├── infrastructure/
│   │   ├── providers/
│   │   │   └── dontpad/
│   │   ├── http/
│   │   ├── security/
│   │   └── logging/
│   ├── presentation/
│   │   └── vscode/
│   │       ├── commands/
│   │       ├── listeners/
│   │       └── ui/
│   └── extension.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   └── fixtures/
├── l10n/
├── resources/
├── scripts/
├── .gitignore
├── .vscodeignore
├── AGENTS.md
├── CONTRIBUTING.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
├── CHANGELOG.md
├── LICENSE
├── README.md
├── README.pt-BR.md
├── package.nls.json
├── package.nls.pt-br.json
├── package.json
├── package-lock.json
├── tsconfig.json
├── eslint.config.mjs
└── vitest.config.ts
```

A estrutura representa a organização desejada e poderá ser simplificada durante o planejamento para evitar abstrações desnecessárias.

---

# 12. Motor de sincronização

## 12.1. Estratégia

O Sync Engine deverá combinar:

- Debounce.
- Intervalo mínimo entre requisições.
- Intervalo máximo de espera.
- Deduplicação.
- Controle de concorrência.
- Fila de capacidade unitária.
- Backoff exponencial.
- Cancelamento de operações.

## 12.2. Configuração preliminar

| Parâmetro | Valor proposto |
|---|---|
| Debounce | 1.500 ms |
| Intervalo mínimo | 10.000 ms |
| Intervalo máximo de espera | 15.000 ms |
| Timeout HTTP | 10.000 ms |
| Tentativas adicionais | 3 |
| Backoff inicial | 5.000 ms |
| Backoff máximo | 120.000 ms |
| Requisições simultâneas | 1 |
| Conteúdo máximo | 64 KiB, sujeito ao limite do provedor |

Esses parâmetros não representam limites oficiais do Dontpad.

Deverão ser revisados após os testes da PoC. O usuário não poderá configurar valores que violem restrições conhecidas do serviço.

## 12.3. Debounce

Após uma alteração, aguardar um período curto para agrupar mudanças consecutivas.

O temporizador deverá ser reiniciado enquanto novas alterações ocorrerem, respeitando o intervalo máximo de espera.

## 12.4. Intervalo mínimo

Garantir um espaçamento mínimo entre requisições consecutivas.

Esse limite deverá ser aplicado inclusive na sincronização manual.

## 12.5. Intervalo máximo

Evitar que um professor digitando continuamente fique indefinidamente sem publicar o código.

Não deverá prevalecer sobre rate limits, falhas de rede ou suspensões de segurança.

## 12.6. Deduplicação

Calcular um hash do conteúdo utilizando SHA-256.

Comparar com o hash do último envio confirmado.

Caso sejam iguais, descartar a publicação.

O hash não deverá ser enviado ao Dontpad nem registrado desnecessariamente nos logs.

## 12.7. Fila

A fila deverá manter apenas a versão mais recente ainda não publicada.

Exemplo:

```text
Documento A - versão 1
Documento A - versão 2
Documento A - versão 3
Documento A - versão 4

Próximo envio: versão 4
```

Se existir uma requisição em andamento, novas alterações deverão substituir o conteúdo pendente, sem iniciar publicações concorrentes.

## 12.8. Retry

Repetições automáticas serão permitidas somente para erros transitórios e operações cuja segurança tenha sido validada na PoC.

- Timeout: avaliar possibilidade de publicação já realizada antes de repetir.
- Falha de rede: retry controlado.
- HTTP 429: respeitar Retry-After, quando disponível.
- HTTP 500–599: retry condicionado à segurança da operação.
- HTTP 400: não realizar retry automático.
- HTTP 401 ou 403: suspender a transmissão.
- Mudança de protocolo ou resposta inválida: suspender e informar incompatibilidade.

Utilizar backoff exponencial com jitter.

Após esgotar as tentativas, aguardar intervenção do professor.

## 12.9. Estados

| Estado | Descrição |
|---|---|
| IDLE | Transmissão desativada |
| STARTING | Validando e iniciando sessão |
| CONNECTED | Sessão ativa |
| PENDING | Atualização pendente |
| SYNCING | Publicação em andamento |
| SYNCED | Publicação confirmada |
| PAUSED | Transmissão pausada |
| RATE_LIMITED | Limitação temporária |
| OFFLINE | Falha de conectividade |
| BLOCKED | Bloqueio de segurança |
| ERROR | Falha que exige atenção |
| STOPPING | Encerramento em andamento |

## 12.10. Consistência

A implementação deverá utilizar identificadores de sessão e versões de documentos para impedir que resultados atrasados de sessões anteriores modifiquem o estado atual.

Uma publicação só deverá ser apresentada como sincronizada quando houver confirmação compatível com o contrato validado do provedor.

---

# 13. Interface e experiência do usuário

## 13.1. Princípios

- Utilizar componentes nativos do VS Code.
- Evitar telas desnecessárias.
- Priorizar comandos simples.
- Notificações não intrusivas.
- Exibir claramente o estado atual.
- Não depender exclusivamente de cores.
- Manter o foco do professor no código.

## 13.2. Barra de status

| Estado | Texto sugerido |
|---|---|
| Inativo | Dontpad: Desativado |
| Conectado | Dontpad: Ativo |
| Pendente | Dontpad: Pendente |
| Sincronizando | Dontpad: Enviando |
| Sincronizado | Dontpad: Sincronizado |
| Pausado | Dontpad: Pausado |
| Limitação | Dontpad: Limite atingido |
| Offline | Dontpad: Offline |
| Bloqueado | Dontpad: Bloqueado |
| Erro | Dontpad: Erro |

Ao posicionar o cursor sobre o indicador, exibir:

- Documento compartilhado.
- Provedor.
- Página de destino.
- Estado atual.
- Horário do último envio confirmado.
- Próxima tentativa, quando aplicável.

## 13.3. Comandos

| Comando | Identificador |
|---|---|
| Iniciar transmissão | dontpadLiveSync.start |
| Encerrar transmissão | dontpadLiveSync.stop |
| Pausar transmissão | dontpadLiveSync.pause |
| Retomar transmissão | dontpadLiveSync.resume |
| Sincronizar agora | dontpadLiveSync.syncNow |
| Configurar página | dontpadLiveSync.setTarget |
| Alterar documento | dontpadLiveSync.changeDocument |
| Copiar endereço | dontpadLiveSync.copyLink |
| Abrir página | dontpadLiveSync.openPage |
| Exibir estado | dontpadLiveSync.showStatus |
| Exibir diagnóstico | dontpadLiveSync.showLogs |
| Limpar configuração | dontpadLiveSync.reset |

## 13.4. Configurações

```json
{
  "dontpadLiveSync.provider": "dontpad",
  "dontpadLiveSync.syncIntervalMs": 10000,
  "dontpadLiveSync.debounceMs": 1500,
  "dontpadLiveSync.maxWaitMs": 15000,
  "dontpadLiveSync.requestTimeoutMs": 10000,
  "dontpadLiveSync.maxDocumentSizeKB": 64,
  "dontpadLiveSync.secretDetection": true,
  "dontpadLiveSync.logLevel": "info"
}
```

Os valores são preliminares.

A URL deverá ser armazenada localmente por padrão, evitando sua inclusão automática em arquivos de configuração versionados.

As configurações deverão possuir validação, limites mínimos e máximos e descrições internacionalizadas.

A proteção essencial não poderá ser desabilitada por configurações provenientes do workspace.

---

# 14. Segurança e privacidade

## 14.1. Classificação dos dados

Todo conteúdo enviado ao Dontpad deverá ser tratado como potencialmente público.

A extensão não poderá prometer:

- Confidencialidade.
- Exclusividade de acesso.
- Controle de leitura.
- Integridade do conteúdo remoto.
- Exclusão definitiva.
- Retenção controlada.

## 14.2. Arquivos bloqueados

Bloquear, no mínimo:

```text
.env
.env.*
*.pem
*.key
*.p12
*.pfx
*.jks
*.keystore
id_rsa
id_ed25519
credentials.json
secrets.json
.npmrc
.netrc
.htpasswd
kubeconfig
```

Também deverão ser considerados padrões sensíveis de diretórios, nomes de arquivos e configurações de infraestrutura.

A lista deverá ser case-insensitive quando apropriado e permitir adicionar novos bloqueios.

## 14.3. Secret Scanner

Detectar possíveis:

- Chaves de API.
- Tokens de acesso.
- Senhas declaradas em código.
- Chaves privadas.
- Tokens JWT.
- Credenciais de bancos de dados.
- Strings de conexão com senhas.
- Credenciais de serviços em nuvem.

A detecção deverá ocorrer antes do envio.

Se um segredo for identificado, a sincronização deverá ser bloqueada e uma mensagem segura apresentada.

A interface não deverá reproduzir o valor completo detectado.

O usuário deverá corrigir o conteúdo antes de prosseguir. O MVP não disponibilizará uma opção para ignorar a detecção durante uma transmissão.

O detector é uma proteção complementar e não garante a identificação de todos os segredos.

## 14.4. Validação da URL

A extensão deverá:

- Aceitar somente HTTPS.
- Validar o hostname utilizando parser de URL.
- Bloquear credenciais embutidas.
- Bloquear domínios semelhantes ou fraudulentos.
- Bloquear destinos locais.
- Rejeitar esquemas não autorizados.
- Validar redirecionamentos.
- Utilizar allowlist de hosts oficiais validados durante a PoC.

Novos provedores deverão possuir suas próprias regras de validação.

## 14.5. Logs

Permitido registrar:

- Identificador local de sessão.
- Estado da sincronização.
- Horário.
- Duração.
- Código HTTP.
- Categoria do erro.
- Número de tentativas.
- Volume de dados em bytes.

Proibido registrar:

- Código-fonte.
- Senhas.
- Tokens.
- Conteúdo de requisições.
- Conteúdo de respostas remotas.
- URL completa de páginas privadas ou não divulgadas.
- Caminhos absolutos desnecessários.

## 14.6. Política de privacidade

- Nenhuma telemetria própria.
- Nenhuma integração de analytics.
- Nenhum envio de dados a serviços de IA.
- Nenhum envio de código para servidores intermediários.
- Nenhuma persistência desnecessária do conteúdo.
- Nenhuma inclusão de arquivos locais não autorizados.
- Nenhuma coleta de informações dos estudantes.

A política deverá explicar que o Dontpad é um serviço externo com suas próprias condições de uso e tratamento dos dados.

## 14.7. Workspace Trust

A extensão deverá impedir sessões de publicação em workspaces não confiáveis.

## 14.8. Segurança da cadeia de dependências

- Manter lockfile versionado.
- Auditar dependências.
- Evitar bibliotecas desnecessárias.
- Executar análise de vulnerabilidades em CI.
- Revisar permissões dos workflows.
- Não incluir credenciais de publicação no repositório.

---

# 15. Observabilidade

## 15.1. Objetivo

Permitir diagnóstico local sem introduzir serviços externos ou coleta indevida.

## 15.2. Output Channel

Criar canal:

`Dontpad Live Sync`

Exemplo:

```text
[INFO] Session started
[INFO] Document authorized
[DEBUG] Update queued
[INFO] Publish completed
[WARN] Provider rate limit detected
[INFO] Synchronization paused
```

## 15.3. Métricas locais

- Publicações realizadas.
- Publicações confirmadas.
- Publicações com falha.
- Atualizações descartadas por deduplicação.
- Atualizações substituídas na fila.
- Bloqueios de segurança.
- Tempo médio de resposta.
- Número de retries.

As métricas deverão permanecer em memória durante a sessão, sem transmissão externa.

Integrações com plataformas de observabilidade poderão ser avaliadas futuramente, mediante consentimento explícito.

---

# 16. Estratégia de testes

## 16.1. Testes unitários

Validar isoladamente:

- Scheduler.
- Debounce.
- Deduplicação.
- Fila.
- Estados.
- Validação de URL.
- Detecção de arquivos sensíveis.
- Secret Scanner.
- Máquina de estados.
- Retry.
- Backoff.
- Cancelamento.
- Sanitização de logs.
- Controle de versões.
- Limites de tamanho.

Utilizar relógios simulados nos testes de temporização.

## 16.2. Testes de integração

Validar:

- Integração com comandos do VS Code.
- Eventos de documentos.
- Configurações.
- Barra de status.
- Ativação e desativação.
- Alteração de arquivo.
- Comunicação HTTP com servidor simulado.
- Comportamento em workspace não confiável.

## 16.3. Testes end-to-end

Simular uma sessão completa:

1. Abrir arquivo.
2. Iniciar compartilhamento.
3. Alterar código.
4. Confirmar publicação.
5. Pausar.
6. Alterar código.
7. Confirmar ausência de envio.
8. Retomar.
9. Confirmar atualização.
10. Encerrar.
11. Confirmar ausência de novas requisições.

## 16.4. Testes de segurança obrigatórios

| ID | Cenário |
|---|---|
| TS-001 | Tentar compartilhar arquivo .env |
| TS-002 | Inserir token no documento autorizado |
| TS-003 | Inserir chave privada no documento |
| TS-004 | Informar domínio não autorizado |
| TS-005 | Trocar para aba com arquivo sensível |
| TS-006 | Reiniciar VS Code com sessão anterior |
| TS-007 | Alterar configuração maliciosamente pelo workspace |
| TS-008 | Receber redirecionamento externo |
| TS-009 | Receber conteúdo remoto malicioso |
| TS-010 | Encerrar transmissão com requisição pendente |
| TS-011 | Trocar destino durante requisição |
| TS-012 | Renomear arquivo para extensão bloqueada |
| TS-013 | Exceder tamanho máximo |
| TS-014 | Inspecionar logs por vazamento de dados |
| TS-015 | Tentar iniciar em workspace não confiável |

## 16.5. Testes de resiliência

- Sem internet.
- Conexão lenta.
- Timeout.
- HTTP 429.
- HTTP 403.
- HTTP 503.
- Resposta inesperada.
- Digitação contínua.
- Alterações muito rápidas.
- Colagem de grandes blocos.
- Unicode e caracteres especiais.
- Encerramento inesperado da IDE.
- Respostas atrasadas.
- Múltiplas janelas do VS Code.

## 16.6. Testes contra o Dontpad real

Os testes automatizados padrão deverão utilizar mocks.

Testes com o Dontpad real deverão ser:

- Executados explicitamente.
- Limitados em frequência.
- Realizados em páginas de teste.
- Permitidos pelas regras do serviço.
- Independentes de pipelines executados repetidamente.

---

# 17. Critérios de aceite

## CA-001 — Instalação segura

Dado que a extensão foi instalada,

quando o VS Code for iniciado,

então nenhuma publicação deverá ocorrer automaticamente.

## CA-002 — Compartilhamento

Dado que existe um documento autorizado,

quando o professor alterar o conteúdo,

então a extensão deverá publicar a versão mais recente dentro dos intervalos permitidos.

## CA-003 — Alterações não salvas

Dado que a sessão está ativa,

quando o professor alterar o documento sem salvá-lo,

então o conteúdo atualizado deverá ser considerado para publicação.

## CA-004 — Troca de aba

Dado que o professor compartilha o documento A,

quando abrir o documento B,

então o documento B não deverá ser publicado.

## CA-005 — Pausa

Dado que existe uma sessão ativa,

quando o professor pausar,

então nenhum novo envio deverá ser iniciado.

## CA-006 — Retomada

Dado que existe uma sessão pausada,

quando o professor retomar,

então o conteúdo atual deverá ser revalidado e agendado para sincronização.

## CA-007 — Encerramento

Dado que existe uma sessão ativa,

quando o professor encerrar,

então nenhum novo envio deverá ser iniciado e a fila deverá ser descartada.

## CA-008 — Segredo detectado

Dado que existe um documento autorizado,

quando for detectada uma possível credencial,

então a publicação deverá ser bloqueada.

## CA-009 — Rate limit

Dado que o provedor respondeu com HTTP 429,

quando a extensão processar a resposta,

então deverá suspender envios pelo período aplicável.

## CA-010 — Falha de conexão

Dado que a conexão foi interrompida,

quando uma publicação falhar,

então o editor deverá permanecer funcional e somente a versão mais recente deverá ser mantida na fila.

## CA-011 — Deduplicação

Dado que o conteúdo é idêntico ao último envio confirmado,

quando o scheduler executar,

então nenhuma requisição desnecessária deverá ser realizada.

## CA-012 — Isolamento

Dado que um estudante alterou a página remota,

quando a extensão executar uma sincronização,

então nenhum arquivo local deverá ser modificado pelo conteúdo remoto.

## CA-013 — Acessibilidade

Dado que o professor utiliza exclusivamente teclado ou leitor de tela,

quando precisar operar a extensão,

então deverá conseguir iniciar, pausar, retomar e encerrar uma sessão.

## CA-014 — Alteração de destino

Dado que existe uma sessão ativa,

quando o destino for alterado,

então nenhuma publicação deverá ocorrer no novo destino sem confirmação.

## CA-015 — Publicação confirmada

Dado que uma requisição foi enviada,

quando o resultado não puder ser confirmado,

então a interface não deverá apresentar sucesso indevidamente.

---

# 18. Histórias de usuário

| ID | História | Prioridade |
|---|---|---|
| US-001 | Como professor, quero configurar uma página para compartilhar código. | P0 |
| US-002 | Como professor, quero compartilhar automaticamente sem copiar e colar. | P0 |
| US-003 | Como professor, quero pausar a transmissão para tratar assuntos privados. | P0 |
| US-004 | Como professor, quero selecionar exatamente qual arquivo será publicado. | P0 |
| US-005 | Como professor, quero saber se o conteúdo foi sincronizado. | P0 |
| US-006 | Como professor, quero evitar publicar credenciais. | P0 |
| US-007 | Como estudante, quero acessar o código pelo navegador. | P0 |
| US-008 | Como estudante, quero acompanhar a versão mais recente do código. | P0 |
| US-009 | Como professor, quero copiar rapidamente o endereço da aula. | P0 |
| US-010 | Como mantenedor, quero testar a integração sem depender do serviço real. | P0 |
| US-011 | Como mantenedor, quero adicionar novos provedores futuramente. | P1 |
| US-012 | Como professor, quero utilizar a extensão no PyCharm. | P2 |
| US-013 | Como professor, quero compartilhar notebooks Jupyter. | P2 |
| US-014 | Como professor, quero compartilhar múltiplos arquivos. | P2 |

---

# 19. Roadmap

## Fase 0 — Pesquisa e viabilidade

**Versão:** 0.0.1

Entregáveis:

- Pesquisa técnica.
- Validação das regras aplicáveis.
- PoC da integração.
- Testes controlados.
- Relatório de viabilidade.
- Decisão Go/No-Go.

Dependência: aprovação humana antes de avançar.

## Fase 1 — Fundação

**Versão:** 0.0.2

Entregáveis:

- Inicialização do repositório.
- Configuração TypeScript.
- Configuração de lint.
- Configuração de testes.
- Estrutura arquitetural.
- Contratos.
- Pipeline de CI.
- Documentação inicial.

## Fase 2 — Núcleo de sincronização

**Versão:** 0.0.3

Entregáveis:

- Session Controller.
- DocumentSnapshot.
- Sync Engine.
- Scheduler.
- Deduplicação.
- Retry.
- Controle de concorrência.
- Máquina de estados.

## Fase 3 — Integração

**Versão:** 0.0.4

Entregáveis:

- Dontpad Provider.
- HTTP Client.
- Validação de destino.
- Publicação.
- Verificação de resultado.
- Tratamento de respostas.
- Mocks do provedor.

## Fase 4 — Interface

**Versão:** 0.0.5

Entregáveis:

- Comandos.
- Listener de documentos.
- Barra de status.
- Configurações.
- Notificações.
- Internacionalização.

## Fase 5 — Segurança e qualidade

**Versão:** 0.0.6

Entregáveis:

- Privacy Guard.
- Secret Scanner.
- Bloqueio de arquivos.
- Workspace Trust.
- Logs sanitizados.
- Testes de segurança.
- Revisão de acessibilidade.
- Auditoria de dependências.

A proteção de segurança deverá estar presente desde os primeiros testes que realizarem publicações reais. Esta fase representa sua consolidação e auditoria.

## Fase 6 — MVP

**Versão:** 0.1.0

Entregáveis:

- Extensão funcional.
- Arquivo VSIX.
- Documentação.
- Relatório de testes.
- Release no GitHub, após aprovação.

## Fase 7 — Piloto educacional

**Versão:** 0.2.0

Entregáveis:

- Teste em aula da Residência em Dados.
- Feedback do professor.
- Feedback dos estudantes.
- Identificação de problemas.
- Correções de usabilidade.

## Fase 8 — Release pública

**Versão:** 1.0.0

Entregáveis:

- Publicação no Marketplace.
- Documentação consolidada.
- Política de privacidade.
- Política de segurança.
- Release estável.

## Fase 9 — Expansão

Entregáveis previstos:

- IntelliJ IDEA.
- PyCharm.
- Jupyter Notebook.
- Múltiplos documentos.
- Outros provedores.

---

# 20. Desenvolvimento orientado a agentes

## 20.1. Diretrizes gerais

O projeto será desenvolvido utilizando OpenCode com uma arquitetura multiagente.

O orquestrador deverá:

- Interpretar integralmente o PRD.
- Identificar dependências.
- Elaborar o plano de execução.
- Selecionar agentes conforme suas competências.
- Delegar tarefas quando apropriado.
- Evitar delegações desnecessárias.
- Validar as entregas.
- Consolidar resultados.
- Manter rastreabilidade.
- Solicitar aprovação nos pontos bloqueantes.

Os papéis definidos a seguir representam competências necessárias, não obrigatoriamente novos agentes.

O orquestrador deverá reutilizar os agentes disponíveis antes de sugerir a criação de novos agentes.

## 20.2. Papéis

| Papel | Responsabilidade | Acesso necessário |
|---|---|---|
| Orquestrador | Planejamento e integração | Ferramentas de coordenação |
| Pesquisador | Validar integração e documentação | Leitura e pesquisa |
| Arquiteto | Contratos e arquitetura | Leitura e análise |
| Desenvolvedor | Implementação principal | Edição e terminal |
| Dev Trainee | Tarefas delimitadas e simples | Conforme permissões existentes |
| QA | Testes e critérios de aceite | Testes e terminal |
| Segurança | Auditoria de riscos | Leitura e ferramentas de análise |
| Acessibilidade | Auditoria de interface | Leitura e validação |
| Documentação | README e documentos técnicos | Edição documental |
| Reviewer | Revisão independente | Leitura e validação |
| Release | CI/CD e empacotamento | Edição e terminal |

Nenhum agente deverá receber automaticamente permissões superiores às suas permissões existentes.

## 20.3. Estratégia de delegação

Delegar quando:

- Existir uma competência especializada.
- A tarefa puder ser executada independentemente.
- Houver benefício de paralelização.
- Houver necessidade de revisão independente.
- A análise exigir grande volume de contexto.
- O custo de uma decisão incorreta for relevante.

Não delegar quando:

- A tarefa for trivial.
- O custo de comunicação superar o benefício.
- A tarefa depender de informações ainda indisponíveis.
- A concorrência puder gerar conflitos de edição.

## 20.4. Contrato de delegação

Cada tarefa deverá conter:

```yaml
task:
  id: TASK-001
  objective: Objetivo da tarefa
  context: Contexto necessário
  requirements:
    - Requisito associado
  dependencies:
    - Dependência
  scope:
    allowed:
      - Arquivo ou módulo autorizado
    forbidden:
      - Escopo proibido
  acceptance_criteria:
    - Critério verificável
  deliverables:
    - Entregável esperado
  validation:
    - Teste ou evidência
```

## 20.5. Contrato de retorno

Cada agente deverá retornar:

```yaml
result:
  task_id: TASK-001
  status: completed
  summary: Resumo
  files_changed: []
  tests_executed: []
  tests_passed: []
  tests_failed: []
  decisions: []
  risks: []
  blockers: []
  recommendations: []
```

Estados permitidos:

- completed
- partial
- blocked
- failed
- needs_review

## 20.6. Controle de concorrência

O orquestrador deverá:

- Definir propriedade dos arquivos.
- Evitar edição simultânea do mesmo módulo.
- Estabelecer contratos antes da implementação paralela.
- Utilizar branches ou worktrees quando necessário.
- Consolidar alterações incrementalmente.
- Executar testes após integração.

## 20.7. Eficiência no consumo de tokens

- Enviar somente o contexto pertinente.
- Evitar retransmitir integralmente o PRD para cada agente.
- Referenciar requisitos por identificador.
- Utilizar documentos persistentes no repositório.
- Solicitar respostas estruturadas e objetivas.
- Selecionar modelos considerando complexidade e capacidade.
- Reservar modelos mais capazes para arquitetura, segurança e problemas complexos.

## 20.8. Revisão independente

O agente que implementou uma funcionalidade crítica não deverá ser seu único validador.

Funcionalidades de segurança, privacidade, sincronização e publicação deverão passar por revisão independente.

---

# 21. Backlog inicial

| ID | Tarefa | Papel principal | Dependência |
|---|---|---|---|
| T001 | Pesquisar integração e termos | Pesquisador | Nenhuma |
| T002 | Criar PoC | Desenvolvedor | T001 |
| T003 | Validar frequência e comportamento | QA | T002 |
| T004 | Documentar decisão Go/No-Go | Arquiteto | T003 |
| T005 | Inicializar repositório | Desenvolvedor | Aprovação T004 |
| T006 | Configurar CI | Release | T005 |
| T007 | Definir arquitetura | Arquiteto | T004 |
| T008 | Definir contratos | Arquiteto | T007 |
| T009 | Implementar Privacy Guard inicial | Desenvolvedor | T008 |
| T010 | Implementar entidades | Desenvolvedor | T008 |
| T011 | Implementar scheduler | Desenvolvedor | T010 |
| T012 | Implementar máquina de estados | Desenvolvedor | T010 |
| T013 | Implementar deduplicação | Dev Trainee ou desenvolvedor | T010 |
| T014 | Implementar retry e backoff | Desenvolvedor | T008 |
| T015 | Implementar Dontpad Provider | Desenvolvedor | T008, T009 |
| T016 | Implementar comandos | Desenvolvedor | T008 |
| T017 | Implementar barra de status | Dev Trainee ou desenvolvedor | T012 |
| T018 | Implementar configurações | Desenvolvedor | T008 |
| T019 | Implementar listener | Desenvolvedor | T011, T012 |
| T020 | Integrar componentes | Desenvolvedor | T009–T019 |
| T021 | Internacionalizar interface | Desenvolvedor | T016–T018 |
| T022 | Implementar testes de segurança | QA | T020 |
| T023 | Auditar segurança | Segurança | T022 |
| T024 | Auditar acessibilidade | Acessibilidade | T021 |
| T025 | Revisar implementação | Reviewer | T020–T024 |
| T026 | Consolidar documentação | Documentação | T025 |
| T027 | Gerar VSIX | Release | T025 |
| T028 | Executar testes finais | QA | T027 |
| T029 | Validar piloto educacional | Proprietário | T028 |
| T030 | Preparar publicação | Release | Aprovação T029 |

Os testes unitários deverão ser desenvolvidos juntamente com cada componente, e não exclusivamente ao final.

---

# 22. CI/CD

## 22.1. Pipeline de integração contínua

Executar a cada pull request:

```text
Checkout
   |
Install dependencies
   |
Lint
   |
Type checking
   |
Unit tests
   |
Integration tests
   |
Security scanning
   |
Build
   |
Package validation
```

## 22.2. Matriz de ambientes

- Ubuntu.
- Windows.
- macOS.

A matriz poderá ser otimizada para controlar o custo de execução, mantendo a validação multiplataforma antes das releases.

## 22.3. Pipeline de release

Executar mediante tag ou disparo manual autorizado:

1. Validar versão.
2. Executar testes.
3. Gerar build.
4. Empacotar VSIX.
5. Gerar checksum.
6. Disponibilizar artefato.
7. Preparar release notes.
8. Criar release autorizada.
9. Publicar no Marketplace mediante aprovação.

Nenhuma publicação pública deverá ser realizada automaticamente antes da autorização inicial do proprietário.

---

# 23. Versionamento

Utilizar Semantic Versioning.

```text
MAJOR.MINOR.PATCH
```

Utilizar Conventional Commits.

Exemplos:

```text
feat(sync): implement document scheduler
fix(provider): handle rate limit responses
test(security): validate sensitive file blocking
docs(readme): add installation instructions
refactor(core): decouple publishing provider
chore(ci): configure test workflow
```

Manter CHANGELOG atualizado.

---

# 24. Definition of Ready

Uma tarefa estará pronta para desenvolvimento quando:

- Possuir objetivo definido.
- Possuir requisito associado.
- Possuir critérios de aceite.
- Possuir dependências identificadas.
- Possuir escopo determinado.
- Possuir entregáveis definidos.
- Não possuir bloqueadores conhecidos.
- Possuir estratégia de validação.

---

# 25. Definition of Done

Uma tarefa estará concluída quando:

- A implementação estiver completa.
- Os requisitos estiverem atendidos.
- O código estiver formatado.
- O lint estiver aprovado.
- A verificação de tipos estiver aprovada.
- Os testes pertinentes estiverem aprovados.
- A documentação estiver atualizada.
- Não existirem segredos introduzidos.
- Não existirem vulnerabilidades críticas conhecidas sem resolução.
- As decisões relevantes estiverem registradas.
- A revisão independente tiver sido realizada quando necessária.
- As evidências estiverem disponíveis.

Não declarar uma tarefa concluída quando os testes obrigatórios não tiverem sido executados.

---

# 26. Riscos

| ID | Risco | Impacto | Mitigação |
|---|---|---|---|
| R001 | Ausência de API oficial estável | Alto | PoC e adaptador desacoplado |
| R002 | Rate limit incompatível | Alto | Controle de frequência e decisão No-Go |
| R003 | Mudança no protocolo do Dontpad | Alto | Testes de contrato |
| R004 | Vazamento de credenciais | Crítico | Privacy Guard e consentimento |
| R005 | Alteração remota por terceiros | Alto | Comunicação unidirecional e aviso |
| R006 | Falha de conectividade | Médio | Fila e retry controlado |
| R007 | Sobrescrita acidental | Alto | Confirmação explícita |
| R008 | Consumo excessivo de recursos | Médio | Scheduler e operações assíncronas |
| R009 | Conflito entre agentes | Médio | Controle de escopo |
| R010 | Incompatibilidade entre sistemas | Médio | Testes multiplataforma |
| R011 | Falsos negativos do scanner | Alto | Seleção explícita e orientação ao usuário |
| R012 | Falsos positivos do scanner | Médio | Diagnóstico seguro e refinamento |
| R013 | Descontinuação do Dontpad | Alto | Arquitetura de provedores |
| R014 | Página dos alunos não atualizar automaticamente | Alto | Validar comportamento na PoC |
| R015 | Automação incompatível com regras do serviço | Alto | Validar autorização antes do MVP |
| R016 | Duas sessões publicando no mesmo destino | Alto | Documentar uso de destino exclusivo por professor |
| R017 | Alunos utilizarem código remoto adulterado | Alto | Avisos e avaliação de provedores somente leitura |

---

# 27. Internacionalização

Idiomas iniciais:

- Português brasileiro: pt-BR.
- Inglês: en.

Todos os textos visíveis deverão estar separados da lógica de negócio.

Utilizar os mecanismos nativos de localização do VS Code.

A documentação deverá ser disponibilizada nos dois idiomas antes da release pública.

---

# 28. Acessibilidade

A extensão deverá seguir as recomendações de acessibilidade do VS Code e utilizar os princípios aplicáveis da WCAG 2.2 AA como referência complementar.

Requisitos:

- Navegação por teclado.
- Compatibilidade com leitores de tela.
- Rótulos compreensíveis.
- Indicadores textuais.
- Não depender exclusivamente de cor.
- Compatibilidade com temas de alto contraste.
- Mensagens de erro objetivas.
- Ausência de notificações excessivas.
- Preservação do foco do editor.
- Uso prioritário de componentes nativos.

O agente de acessibilidade deverá documentar os critérios aplicáveis e os testes efetivamente realizados, sem declarar conformidade integral não validada.

---

# 29. Estratégia open source

## 29.1. Licenciamento

Utilizar licença MIT, após confirmação do proprietário.

## 29.2. Documentação

Disponibilizar:

- README.md.
- README.pt-BR.md.
- CONTRIBUTING.md.
- SECURITY.md.
- CODE_OF_CONDUCT.md.
- CHANGELOG.md.
- ARCHITECTURE.md.
- PRIVACY.md.

## 29.3. Comunidade

O repositório deverá facilitar:

- Reporte de bugs.
- Sugestão de melhorias.
- Contribuição de código.
- Adição de novos provedores.
- Traduções.
- Correções de acessibilidade.

## 29.4. Identidade

Dontpad Live Sync é um nome provisório para um projeto independente.

O projeto não deverá sugerir vínculo oficial com os mantenedores do Dontpad.

O nome, descrição e identidade visual deverão ser revisados antes da publicação pública.

---

# 30. Evolução futura

## v0.2.x

- Ajustes identificados no piloto.
- Melhoria de notificações.
- Melhorias no scheduler.
- Aperfeiçoamento do Secret Scanner.

## v0.3.x

- Múltiplos documentos.
- Compartilhamento de trechos.
- Perfis de aulas.

## v0.4.x

- Jupyter Notebook.
- Exportação de células de código.
- Separação de células Markdown e código.
- Controle de exclusão de outputs sensíveis.

## v1.0.0

- Release pública estável para VS Code.

## v1.x

- Novos adaptadores.
- Suporte a Etherpad.
- Suporte a provedores próprios.
- Compartilhamento somente leitura, quando suportado.
- Integração com ferramentas educacionais.

## v2.x

- Plugin IntelliJ Platform.
- IntelliJ IDEA.
- PyCharm.
- Outras IDEs JetBrains, conforme compatibilidade.

A implementação JetBrains deverá compartilhar especificações, contratos conceituais e fixtures de teste com o projeto VS Code, sem pressupor reutilização direta do código TypeScript.

---

# 31. Instruções iniciais ao orquestrador

Ao receber este PRD:

1. Leia integralmente o documento.
2. Verifique se já existe um repositório.
3. Inspecione as instruções existentes no AGENTS.md, quando disponível.
4. Identifique os agentes e suas competências.
5. Não crie novos agentes sem necessidade.
6. Elabore um plano técnico inicial.
7. Identifique ambiguidades e bloqueadores.
8. Inicie exclusivamente a Fase 0.
9. Delegue pesquisas especializadas quando necessário.
10. Consulte fontes oficiais prioritariamente.
11. Investigue implementações open source respeitando suas licenças.
12. Não presuma que endpoints históricos continuam funcionando.
13. Execute testes controlados.
14. Documente todas as evidências.
15. Apresente relatório de viabilidade.
16. Solicite aprovação humana para iniciar o MVP.

## Restrições obrigatórias

- Não iniciar o MVP antes da aprovação da PoC.
- Não inventar APIs ou endpoints.
- Não contornar mecanismos de segurança.
- Não utilizar páginas pertencentes a terceiros em testes.
- Não adicionar backend sem necessidade.
- Não adicionar banco de dados.
- Não introduzir dependências desnecessárias.
- Não implementar funcionalidades fora do escopo.
- Não modificar projetos externos.
- Não solicitar permissões excessivas.
- Não publicar externamente sem autorização.
- Não registrar informações sensíveis.
- Não declarar sucesso sem evidências.
- Não substituir o Dontpad sem aprovação.

## Primeiro resultado esperado

O orquestrador deverá entregar:

- Plano inicial.
- Estratégia de delegação.
- Pesquisa técnica.
- Resultado da PoC.
- Avaliação de riscos.
- Limitações verificadas.
- Decisão recomendada Go/No-Go.
- Próximos passos.

---

# 32. Referências técnicas

- VS Code Extension API: https://code.visualstudio.com/api
- VS Code API Reference: https://code.visualstudio.com/api/references/vscode-api
- VS Code Extension Samples: https://github.com/microsoft/vscode-extension-samples
- Testing Extensions: https://code.visualstudio.com/api/working-with-extensions/testing-extension
- Publishing Extensions: https://code.visualstudio.com/api/working-with-extensions/publishing-extension
- JetBrains Platform SDK: https://plugins.jetbrains.com/docs/intellij/welcome.html
- Dontpad: https://dontpad.com
- TypeScript: https://www.typescriptlang.org/
- Vitest: https://vitest.dev/
- GitHub Actions: https://docs.github.com/actions
- Semantic Versioning: https://semver.org/
- Conventional Commits: https://www.conventionalcommits.org/
- WCAG 2.2: https://www.w3.org/TR/WCAG22/

---

# 33. Condição final de sucesso

O projeto será considerado bem-sucedido quando um professor conseguir instalar a extensão, selecionar um documento, informar uma página do Dontpad e compartilhar automaticamente o código durante uma aula, enquanto os estudantes acompanham o conteúdo pelo navegador, respeitando as limitações técnicas e as condições do serviço.

O professor deverá manter controle integral sobre o início, a pausa e o encerramento da publicação.

A solução deverá permanecer simples, gratuita, segura, acessível, documentada e sustentável.

**Fim do PRD.**
