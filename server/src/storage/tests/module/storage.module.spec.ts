import { ConfigModule } from '@nestjs/config';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { GcsService, S3Service } from '../../services';
import { STORAGE_SERVICE_TOKEN } from '../../storage.constants';
import { StorageProvider } from '../../storage.enums';
import { StorageModule } from '../../storage.module';

jest.mock('../../services', () => ({
  GcsService: jest.fn(),
  S3Service: jest.fn(),
}));

const GcsServiceMock = jest.mocked(GcsService);
const S3ServiceMock = jest.mocked(S3Service);
const STORAGE_CONSUMER_TOKEN = Symbol('STORAGE_CONSUMER_TOKEN');

async function createTestingModule(
  provider: StorageProvider,
): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        ignoreEnvFile: true,
        isGlobal: true,
        load: [() => ({ TNC_STORAGE_PROVIDER: provider })],
        skipProcessEnv: true,
      }),
      StorageModule,
    ],
    providers: [
      {
        provide: STORAGE_CONSUMER_TOKEN,
        inject: [STORAGE_SERVICE_TOKEN],
        useFactory: (storageService: unknown) => storageService,
      },
    ],
  }).compile();
}

describe('StorageModule', () => {
  let moduleRef: TestingModule;

  afterEach(async () => {
    await moduleRef?.close();
    jest.clearAllMocks();
  });

  it('exports an S3Service for the S3 provider', async () => {
    moduleRef = await createTestingModule(StorageProvider.S3);

    expect(moduleRef.get(STORAGE_CONSUMER_TOKEN)).toBeInstanceOf(S3Service);
    expect(S3ServiceMock).toHaveBeenCalledTimes(1);
    expect(GcsServiceMock).not.toHaveBeenCalled();
  });

  it('exports a GcsService for the GCS provider', async () => {
    moduleRef = await createTestingModule(StorageProvider.GCS);

    expect(moduleRef.get(STORAGE_CONSUMER_TOKEN)).toBeInstanceOf(GcsService);
    expect(GcsServiceMock).toHaveBeenCalledTimes(1);
    expect(S3ServiceMock).not.toHaveBeenCalled();
  });
});
