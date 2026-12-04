# Referência de Comandos — Dontpad Live Sync

Todos os comandos são acessados pela Paleta de Comandos do VS Code (`Ctrl+Shift+P` no Linux/Windows ou `Cmd+Shift+P` no macOS).

## Tabela rápida

| Comando (PT-BR) | Comando (EN) | Identificador | Uso principal |
|---|---|---|---|
| **Dontpad: Configurar página** | Dontpad: Configure Page | `dontpadLiveSync.setTarget` | Escolher o endpoint base (`https://dontpad.com/`) e o sufixo da página |
| **Dontpad: Iniciar transmissão** | Dontpad: Start Broadcasting | `dontpadLiveSync.start` | Fixar o arquivo ativo e iniciar a sincronização |
| **Dontpad: Encerrar transmissão** | Dontpad: Stop Broadcasting | `dontpadLiveSync.stop` | Parar a sincronização e liberar o arquivo fixado |
| **Dontpad: Pausar** | Dontpad: Pause | `dontpadLiveSync.pause` | Suspender envios temporariamente mantendo a sessão |
| **Dontpad: Retomar** | Dontpad: Resume | `dontpadLiveSync.resume` | Retomar envios após pausa |
| **Dontpad: Sincronizar agora** | Dontpad: Sync Now | `dontpadLiveSync.syncNow` | Solicitar envio imediato (respeitando o intervalo mínimo) |
| **Dontpad: Alterar documento** | Dontpad: Change Document | `dontpadLiveSync.changeDocument` | Trocar o arquivo transmitido mantendo o mesmo destino |
| **Dontpad: Copiar endereço** | Dontpad: Copy Address | `dontpadLiveSync.copyLink` | Copiar a URL completa da página para a área de transferência |
| **Dontpad: Abrir página** | Dontpad: Open Page | `dontpadLiveSync.openPage` | Abrir a página configurada no navegador padrão |
| **Dontpad: Exibir estado** | Dontpad: Show Status | `dontpadLiveSync.showStatus` | Ver o estado atual e ações rápidas (ex.: resolver conflito) |
| **Dontpad: Exibir diagnóstico** | Dontpad: Show Diagnostics | `dontpadLiveSync.showLogs` | Abrir o canal de logs sanitizados (`Output`) |
| **Dontpad: Limpar configuração** | Dontpad: Clear Configuration | `dontpadLiveSync.reset` | Encerrar a sessão e apagar destino/confirmações locais |

---

## Detalhamento de cada comando

### 1. Dontpad: Configurar página (`dontpadLiveSync.setTarget`)
Define o endereço de destino em dois passos:
1. Seleciona o endpoint base pré-definido (`https://dontpad.com/` por padrão ou `https://www.dontpad.com/`).
2. Solicita o sufixo/caminho final da página (ex.: `aularesidencia` ou `turma/aula01`), validando em tempo real contra caracteres inválidos, espaços, caminhos relativos (`..`) e rotas reservadas.

- **Onde fica salvo:** o sufixo (`pagePath`) é salvo localmente no `globalState` do VS Code, fora do `.vscode/settings.json` do projeto.
- **Aviso:** se você já tinha outra página configurada, o comando pede confirmação antes de trocar. Evite trocar de página em menos de 10 minutos para reduzir o risco de HTTP 429 do Dontpad.

### 2. Dontpad: Iniciar transmissão (`dontpadLiveSync.start`)
Fixa (*pinning*) o documento aberto no editor ativo e inicia a transmissão para a página configurada.

- **Fluxo:**
  1. Valida o arquivo no `PrivacyGuard` (bloqueia arquivos sensíveis como `.env`, `*.pem`, `*.key` e possíveis segredos no código).
  2. Verifica o cooldown de 10 minutos caso você tenha trocado de página recentemente.
  3. No primeiro uso, exibe confirmação informando que páginas do Dontpad são públicas e editáveis por qualquer pessoa com a URL.
  4. Faz leitura inicial (*bootstrap*) da página remota; se já existir conteúdo diferente no Dontpad, pede confirmação explícita antes de sobrescrever.
- **Comportamento ao trocar de aba:** somente o arquivo fixado é sincronizado; abrir outros arquivos não envia o conteúdo deles.
- **Nota (`v0.1.0`):** devido ao `BUG-001` (ver `KNOWN_ISSUES.md`), execute **Configurar página** antes de **Iniciar transmissão** no primeiro uso.

### 3. Dontpad: Encerrar transmissão (`dontpadLiveSync.stop`)
Encerra a sessão ativa, cancela temporizadores e requisições em andamento e libera o documento fixado. O destino configurado continua salvo para a próxima aula.

### 4. Dontpad: Pausar (`dontpadLiveSync.pause`)
Suspende temporariamente o envio de atualizações sem encerrar a sessão nem perder o vínculo com o documento fixado. Útil quando você quer testar ou editar algo antes de exibir aos alunos.

### 5. Dontpad: Retomar (`dontpadLiveSync.resume`)
Reativa os envios automáticos após uma pausa, retomando a sincronização do documento fixado.

### 6. Dontpad: Sincronizar agora (`dontpadLiveSync.syncNow`)
Solicita a publicação imediata da versão atual do documento fixado, sem esperar o tempo de *debounce*.

- **Limite de segurança:** continua respeitando o intervalo mínimo configurado (`>= 5.500 ms`, padrão `10.000 ms`), deduplicação (não envia se o texto não mudou) e verificação de privacidade.

### 7. Dontpad: Alterar documento (`dontpadLiveSync.changeDocument`)
Troca o arquivo que está sendo transmitido para o documento atualmente aberto em foco, **reaproveitando o mesmo destino (path)** já configurado.

- **Como funciona:** encerra a sessão do arquivo anterior e inicia automaticamente no novo arquivo ativo. Se o Dontpad já contiver o texto do arquivo anterior, será exibida a confirmação de sobrescrita antes do envio.

### 8. Dontpad: Copiar endereço (`dontpadLiveSync.copyLink`)
Copia a URL completa da página configurada (ex.: `https://dontpad.com/aularesidencia`) para a área de transferência, pronta para compartilhar com os alunos.

### 9. Dontpad: Abrir página (`dontpadLiveSync.openPage`)
Abre a página configurada diretamente no navegador padrão do sistema para conferência visual.

### 10. Dontpad: Exibir estado (`dontpadLiveSync.showStatus`)
Também acionado ao clicar no item **Dontpad Live Sync** na barra de status (canto inferior direito). Exibe o estado atual da sincronização e um menu com ações contextuais disponíveis naquele momento, como:
- **Sobrescrever agora** (resolução em 1 clique quando em estado `CONFLICT`);
- Alternar política de conflito entre **modo seguro (`safe`)** e **sobrescrita do instrutor (`instructor_override`)** após o *bootstrap*;
- Pausar, retomar, sincronizar agora, encerrar transmissão ou abrir diagnóstico.

### 11. Dontpad: Exibir diagnóstico (`dontpadLiveSync.showLogs`)
Abre a aba **Output → Dontpad Live Sync** com os logs operacionais da extensão.

- **Privacidade:** os logs são sanitizados — o conteúdo do documento, segredos detectados e o caminho da página nunca são registrados em claro (URLs aparecem mascaradas como `https://dontpad.com/***`).

### 12. Dontpad: Limpar configuração (`dontpadLiveSync.reset`)
Encerra qualquer transmissão ativa e limpa o caminho salvo localmente (`targetPath`), a confirmação inicial de primeiro envio e o registro local de cooldown.
