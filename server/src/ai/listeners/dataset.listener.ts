import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DatasetEventKey } from '../../datasets/dataset.enums';
import type {
  IDatasetDeletedEvent,
  IDatasetUploadedEvent,
} from '../../datasets/interface/event-bus-service.interface';
import { DatasetProcessorService } from '../services';

@Injectable()
export class DatasetEventListener {
  constructor(
    private readonly datasetProcessorService: DatasetProcessorService,
  ) {}

  @OnEvent(DatasetEventKey.DATASET_UPLOADED, {
    async: true,
    suppressErrors: true,
  })
  async onDatasetUploaded(payload: IDatasetUploadedEvent): Promise<void> {
    await this.datasetProcessorService.processDataset(payload);
  }

  @OnEvent(DatasetEventKey.DATASET_DELETED)
  async onDatasetDeleted(payload: IDatasetDeletedEvent) {
    console.log(payload);
  }
}
