# Known Issues / Bugs Conhecidos

## BUG-001 — `Dontpad: Iniciar transmissão` cancela silenciosamente se nenhuma página tiver sido configurada antes

- **Versão afetada:** `v0.1.0`
- **Severidade:** Média (UX no primeiro uso)
- **Arquivo:** `src/presentation/vscode/commands/command-registry.ts`
- **Status:** Aberto (registrado para correção futura)

### Descrição
Ao executar `Dontpad: Iniciar transmissão` (`dontpadLiveSync.start`) sem ter configurado uma página destino previamente, o fluxo tenta abrir `this.setTarget()` internamente. Porém, `start()` já executa dentro da guarda de exclusividade `runExclusive()` (`this.busy = true`), e `setTarget()` também invoca `runExclusive(..., false)`. Como `this.busy` já está ativo, `setTarget()` retorna `false` imediatamente e `start()` encerra sem exibir o seletor de página nem mensagem de erro.

### Contorno atual (workaround)
Executar **`Dontpad: Configurar página`** (`dontpadLiveSync.setTarget`) **antes** de executar **`Dontpad: Iniciar transmissão`** (`dontpadLiveSync.start`).

### Correção planejada
Extrair a lógica interna de `setTarget()` para um método privado `setTargetUnlocked()` e chamá-lo dentro de `startUnlocked()`, mantendo `runExclusive()` apenas nos pontos de entrada públicos (`start()` e `setTarget()`). Adicionar teste unitário de regressão em `tests/unit/presentation-vscode.test.ts` cobrindo `start()` com `targetPath` vazio.
