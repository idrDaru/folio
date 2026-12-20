import { Injectable } from '@nestjs/common';
import { IProcessDatasetProps } from '../interfaces/document-processor-service.interface';
import { PdfProcessorService } from './pdf-processor.service';

@Injectable()
export class DatasetProcessorService {
  constructor(private readonly pdfProcessorService: PdfProcessorService) {}

  async processDataset({ src, type, datasetId }: IProcessDatasetProps) {
    await this.pdfProcessorService.processPdf({ src, datasetId });
  }
}
