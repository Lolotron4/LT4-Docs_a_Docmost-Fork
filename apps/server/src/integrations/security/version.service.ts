import { Inject, Injectable } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import {
  CacheKey,
  LATEST_VERSION_CACHE_TTL_MS,
} from '../../common/helpers/cache-keys';
import { EnvironmentService } from '../environment/environment.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const packageJson = require('./../../../package.json');

const LT4_REPO = 'Lolotron4/LT4-Docs_a_Docmost-Fork';

// LT4-Fork: Die neueste Version ist die Nummer in version.ts auf main. Aus main
// entsteht das Image, eigene Releases oder Tags pro Version gibt es nicht.
export const LT4_VERSION_URL = `https://raw.githubusercontent.com/${LT4_REPO}/main/apps/client/src/lt4/version.ts`;

@Injectable()
export class VersionService {
  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly environmentService: EnvironmentService,
  ) {}

  async getVersion() {
    const lt4LatestVersion = await this.getLatestLt4Version();

    return {
      currentVersion: packageJson?.version,
      lt4LatestVersion,
      lt4ReleaseUrl: lt4ReleaseUrl(lt4LatestVersion),
    };
  }

  /** Neueste LT4-Version, null wenn unbekannt oder die Prüfung aus ist. */
  private async getLatestLt4Version(): Promise<string | null> {
    if (this.environmentService.isDisableVersionCheck()) return null;

    try {
      const cached = await this.cacheManager.get<string>(
        CacheKey.LT4_LATEST_VERSION,
      );
      if (cached) return cached;

      const response = await fetch(LT4_VERSION_URL, {
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) return null;

      const latest = parseLt4Version(await response.text());
      if (latest) {
        await this.cacheManager.set(
          CacheKey.LT4_LATEST_VERSION,
          latest,
          LATEST_VERSION_CACHE_TTL_MS,
        );
      }
      return latest;
    } catch (err) {
      // Ohne Internet gibt es nur keinen Hinweis.
      return null;
    }
  }
}

export function parseLt4Version(source: string): string | null {
  const match = /\bLT4_VERSION\s*=\s*["'](\d+\.\d+\.\d+)["']/.exec(source);
  return match ? match[1] : null;
}

/** Abschnitt "Neu in vX.Y.Z" der README. */
function lt4ReleaseUrl(version: string | null): string {
  const readme = `https://github.com/${LT4_REPO}#readme`;
  if (!version) return readme;
  return `https://github.com/${LT4_REPO}/blob/main/README.md#neu-in-v${version.replace(/\./g, '')}`;
}
