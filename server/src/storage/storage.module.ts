import { Module } from '@nestjs/common';
import { STORAGE_SERVICE_TOKEN } from './storage.constants';
import { ConfigService } from '@nestjs/config';
import { storageServiceFactory } from './factories';

@Module({
  providers: [
    {
      provide: STORAGE_SERVICE_TOKEN,
      inject: [ConfigService],
      useFactory: storageServiceFactory,
    },
  ],
  exports: [STORAGE_SERVICE_TOKEN],
})
export class StorageModule {}
