import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DatasetEventKey } from '../../datasets/dataset.enums';
import type { IDatasetUploadedEvent } from '../../datasets/interface/event-bus-service.interface';
import { ExtractionService } from '../services';

@Injectable()
export class DatasetEventListener {
  constructor(private readonly extractionService: ExtractionService) {}

  @OnEvent(DatasetEventKey.DATASET_UPLOADED, {
    async: true,
    suppressErrors: true,
  })
  async onDatasetUploaded(payload: IDatasetUploadedEvent): Promise<void> {
    await this.extractionService.extract({ src: payload.src });
  }
}
