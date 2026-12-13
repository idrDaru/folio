import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { DatasetService, EventBusService } from './services';
import { PrismaModule } from '../prisma/prisma.module';
import { DatasetController } from './controllers';

@Module({
  imports: [StorageModule, PrismaModule],
  providers: [DatasetService, EventBusService],
  controllers: [DatasetController],
})
export class DatasetModule {}
