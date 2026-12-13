import { ConfigService } from '@nestjs/config';
import { IStorageService } from '../interfaces/service.interface';
import { StorageProvider } from '../storage.enums';
import { GcsService, S3Service } from '../services';

export function storageServiceFactory(
  configService: ConfigService,
): IStorageService {
  const configuredProvider = configService.get<string>('STORAGE_PROVIDER');
  const provider = Object.values(StorageProvider).includes(
    configuredProvider as StorageProvider,
  )
    ? configuredProvider
    : StorageProvider.S3;

  if (provider === StorageProvider.GCS) {
    return new GcsService(configService);
  }

  return new S3Service(configService);
}
