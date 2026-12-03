import type { ExtensionContext } from 'vscode';

/**
 * Ponto de entrada da extensão. A integração real (comandos, sessão de
 * sincronização e UI) será implementada nas fases seguintes do roadmap.
 */
export function activate(_context: ExtensionContext): void {
  // Intencionalmente vazio na Fase 1: apenas contratos e fundação.
}

export function deactivate(): void {
  // Nada a liberar ainda.
}
