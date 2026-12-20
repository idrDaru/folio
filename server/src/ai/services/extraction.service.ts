import { Injectable, Logger } from '@nestjs/common';
import { PDFParse } from 'pdf-parse';
import { IExtractProps } from '../interfaces/extraction-service.interface';

@Injectable()
export class ExtractionService {
  private readonly logger: Logger = new Logger(ExtractionService.name);

  async extract({ src }: IExtractProps) {
    const pdfParser = new PDFParse({ url: src });
    try {
      return await pdfParser.getText({ pageJoiner: '' });
    } catch (error) {
      this.logger.error(error);
    } finally {
      await pdfParser.destroy();
    }
  }
}
