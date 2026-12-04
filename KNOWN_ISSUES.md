# Known Issues / Bugs Conhecidos

## BUG-001 — `Dontpad: Iniciar transmissão` cancela silenciosamente se nenhuma página tiver sido configurada antes

- **Versão afetada:** `v0.1.0`
- **Severidade:** Média (UX no primeiro uso)
- **Arquivo:** `src/presentation/vscode/commands/command-registry.ts`
- **Status:** Resolvido na branch `feature/provider-vps`

### Descrição
Ao executar `Dontpad: Iniciar transmissão` (`dontpadLiveSync.start`) sem ter configurado uma página destino previamente, o fluxo tenta abrir `this.setTarget()` internamente. Porém, `start()` já executa dentro da guarda de exclusividade `runExclusive()` (`this.busy = true`), e `setTarget()` também invoca `runExclusive(..., false)`. Como `this.busy` já está ativo, `setTarget()` retorna `false` imediatamente e `start()` encerra sem exibir o seletor de página nem mensagem de erro.

### Correção aplicada
A lógica foi extraída para `setTargetUnlocked()` e `startUnlocked()` a chama diretamente, sem reentrar em `runExclusive()`. O teste de regressão em `tests/unit/presentation-vscode.test.ts` inicia sem `targetPath`, configura o destino e confirma que a inicialização prossegue.
