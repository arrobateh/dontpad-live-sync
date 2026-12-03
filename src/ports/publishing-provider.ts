import type {
  ProviderCapabilities,
  PublishOptions,
  PublishResult,
  ReadResult,
  VerifyResult,
} from '../domain/types/sync';
import type { EndpointPreset, TargetInput, ValidatedTarget } from '../domain/types/target';

export interface PublishingProvider {
  readonly id: string;
  getEndpointPresets(): readonly EndpointPreset[];
  validateTarget(input: TargetInput): ValidatedTarget;
  getCapabilities(): ProviderCapabilities;
  read(target: ValidatedTarget, options?: { lastModified?: number }): Promise<ReadResult>;
  publish(
    target: ValidatedTarget,
    content: string,
    options: PublishOptions,
  ): Promise<PublishResult>;
  verify?(target: ValidatedTarget, expectedContent: string): Promise<VerifyResult>;
}
