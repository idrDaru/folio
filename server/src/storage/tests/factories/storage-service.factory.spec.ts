import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GcsService, S3Service } from '../../services';
import { StorageProvider } from '../../storage.enums';
import { storageServiceFactory } from '../../factories/storage-service.factory';

jest.mock('../../services', () => ({
  GcsService: jest.fn(),
  S3Service: jest.fn(),
}));

const GcsServiceMock = jest.mocked(GcsService);
const S3ServiceMock = jest.mocked(S3Service);

function createConfigService(provider?: string) {
  const get = jest.fn().mockReturnValue(provider);

  return {
    configService: { get } as unknown as ConfigService,
    get,
  };
}

describe('storageServiceFactory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates S3Service for the S3 provider', () => {
    const { configService, get } = createConfigService(StorageProvider.S3);

    storageServiceFactory(configService);

    expect(get).toHaveBeenCalledWith('TNC_STORAGE_PROVIDER');
    expect(S3ServiceMock).toHaveBeenCalledWith(configService);
    expect(GcsServiceMock).not.toHaveBeenCalled();
  });

  it('creates GcsService for the GCS provider', () => {
    const { configService } = createConfigService(StorageProvider.GCS);

    storageServiceFactory(configService);

    expect(GcsServiceMock).toHaveBeenCalledWith(configService);
    expect(S3ServiceMock).not.toHaveBeenCalled();
  });

  it.each([undefined, '', 'MINIO', 'gcs'])(
    'falls back to S3Service for an unsupported provider: %p',
    (provider) => {
      const { configService } = createConfigService(provider);

      storageServiceFactory(configService);

      expect(S3ServiceMock).toHaveBeenCalledWith(configService);
      expect(GcsServiceMock).not.toHaveBeenCalled();
    },
  );
});
