import type { ExtensionConfig } from '../domain/types/config';
import type { TargetInput } from '../domain/types/target';

export interface ConfigurationStore {
  getConfig(): ExtensionConfig;
  getTargetInput(): TargetInput;
  saveTarget(input: TargetInput, providerId?: 'livepad' | 'dontpad'): Promise<void>;
  saveLocalTargetPath(path: string): Promise<void>;
  saveTargetBaseUrl(baseUrl: string): Promise<void>;
  onChange(listener: (config: ExtensionConfig) => void): { dispose(): void };
}
