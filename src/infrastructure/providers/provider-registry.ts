import { InvalidTargetError } from '../../domain/errors';
import type {
  ProviderCapabilities,
  PublishOptions,
  PublishResult,
  ReadOptions,
  ReadResult,
  VerifyOptions,
  VerifyResult,
} from '../../domain/types/sync';
import type { EndpointPreset, TargetInput, ValidatedTarget } from '../../domain/types/target';
import type { PublishingProvider } from '../../ports/publishing-provider';

/** Agrega provedores e roteia cada operação pelo providerId do destino validado. */
export class ProviderRegistry implements PublishingProvider {
  readonly id = 'dynamic';
  private readonly providers: ReadonlyMap<string, PublishingProvider>;

  constructor(providers: readonly PublishingProvider[]) {
    this.providers = new Map(providers.map((provider) => [provider.id, provider]));
    if (this.providers.size !== providers.length) {
      throw new Error('IDs de provedores duplicados no registro.');
    }
  }

  getEndpointPresets(): readonly EndpointPreset[] {
    return [...this.providers.values()].flatMap((provider) => provider.getEndpointPresets());
  }

  validateTarget(input: TargetInput): ValidatedTarget {
    const dontpad = this.providers.get('dontpad');
    const dontpadPresets = dontpad?.getEndpointPresets() ?? [];
    const providerId = dontpadPresets.some((preset) => preset.baseUrl === input.baseUrl)
      ? 'dontpad'
      : 'livepad';
    return this.getProvider(providerId).validateTarget(input);
  }

  getCapabilities(): ProviderCapabilities {
    const provider = this.providers.get('livepad') ?? this.providers.values().next().value;
    if (!provider) throw new Error('Nenhum provedor foi registrado.');
    return provider.getCapabilities();
  }

  read(target: ValidatedTarget, options?: ReadOptions): Promise<ReadResult> {
    return this.getProvider(target.providerId).read(target, options);
  }

  publish(
    target: ValidatedTarget,
    content: string,
    options: PublishOptions,
  ): Promise<PublishResult> {
    return this.getProvider(target.providerId).publish(target, content, options);
  }

  verify(
    target: ValidatedTarget,
    expectedContent: string,
    options?: VerifyOptions,
  ): Promise<VerifyResult> {
    const provider = this.getProvider(target.providerId);
    if (!provider.verify)
      throw new InvalidTargetError('O provedor não oferece verificação remota.');
    return provider.verify(target, expectedContent, options);
  }

  private getProvider(providerId: string): PublishingProvider {
    const provider = this.providers.get(providerId);
    if (!provider) throw new InvalidTargetError(`Provedor não registrado: ${providerId}.`);
    return provider;
  }
}

export { ProviderRegistry as DynamicPublishingProvider };
