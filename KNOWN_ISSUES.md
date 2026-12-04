# Known Issues / Bugs Conhecidos

## BUG-001 — `Dontpad: Iniciar transmissão` cancela silenciosamente se nenhuma página tiver sido configurada antes

- **Versão afetada:** `v0.1.0` (empacotamento inicial em `main`)
- **Severidade:** Média (UX no primeiro uso)
- **Arquivo:** `src/presentation/vscode/commands/command-registry.ts`
- **Status:** Corrigido nas branches `feature/provider-vps` / `fix/acessibility` com teste unitário de regressão (`tests/unit/presentation-vscode.test.ts`); **pendente de merge em `main` e de nova release publicada**. Não considere encerrado em versões já distribuídas sem confirmação de release.

### Descrição
Ao executar `Dontpad: Iniciar transmissão` (`dontpadLiveSync.start`) sem ter configurado uma página destino previamente, `start()` chamava `this.setTarget()` estando já dentro da guarda `runExclusive()`. Como `setTarget()` também invocava `runExclusive(..., false)`, retornava `false` silenciosamente.

### Contorno na versão `v0.1.0` anterior à correção
Executar **`Dontpad: Configurar página`** (`dontpadLiveSync.setTarget`) antes de **`Dontpad: Iniciar transmissão`**.

### Correção aplicada (pendente de merge/release)
A lógica interna foi extraída para `setTargetUnlocked()`, chamada diretamente por `startUnlocked()`, mantendo `runExclusive()` apenas nos comandos públicos (`start()` e `setTarget()`), coberta por teste de regressão.
