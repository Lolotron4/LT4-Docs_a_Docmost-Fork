// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { DropboxProvider } from './dropbox';
import { GoogleDriveProvider } from './gdrive';
import { LocalFolderProvider } from './local';
import { TokenKeeper } from './oauth';
import { OneDriveProvider } from './onedrive';
import { S3Provider } from './s3';
import { SftpProvider } from './sftp';
import { ExternalProvider, ExternalStorageError, StorageType, TargetConfig } from './types';
import { WebDavProvider } from './webdav';

export * from './types';

export type AccountProvider = ExternalProvider & { account(): Promise<string> };

export function createProvider(
  type: StorageType,
  cfg: TargetConfig,
  onRotate?: (refreshToken: string) => void,
  onHostKey?: (fingerprint: string) => void,
): ExternalProvider {
  switch (type) {
    case 'webdav':
      return new WebDavProvider(cfg);
    case 'sftp':
      return new SftpProvider(cfg, onHostKey);
    case 's3':
      return new S3Provider(cfg);
    case 'local':
      return new LocalFolderProvider(cfg);
    case 'dropbox':
      return new DropboxProvider(cfg, new TokenKeeper('dropbox', cfg, onRotate));
    case 'onedrive':
      return new OneDriveProvider(cfg, new TokenKeeper('onedrive', cfg, onRotate));
    case 'gdrive':
      return new GoogleDriveProvider(cfg, new TokenKeeper('gdrive', cfg, onRotate));
    default:
      throw new ExternalStorageError(`Unbekannter Speichertyp: ${type}`, false);
  }
}
