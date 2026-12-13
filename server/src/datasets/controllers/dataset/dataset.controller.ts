import { Body, Controller, Post } from '@nestjs/common';
import { DatasetService } from '../../services';
import {
  MultipartAbortDto,
  MultipartCompleteDto,
  MultipartPresignedUrlsDto,
} from './dtos';

@Controller('dataset')
export class DatasetController {
  constructor(private readonly datasetService: DatasetService) {}

  @Post('multipart/presigned-urls')
  generateMultipartPresignedUrls(@Body() body: MultipartPresignedUrlsDto) {
    return this.datasetService.generateMultipartUploadPresignedUrls({
      fileMimeType: body.fileMimeType,
      fileName: body.fileName,
      fileSize: body.fileSize,
    });
  }

  @Post('multipart/complete')
  completeMultipart(@Body() body: MultipartCompleteDto) {
    return this.datasetService.completeMultipartUpload({
      datasetId: body.datasetId,
      parts: body.parts,
    });
  }

  @Post('multipart/abort')
  abortMultipart(@Body() body: MultipartAbortDto) {
    return this.datasetService.abortMultipartUpload({
      datasetId: body.datasetId,
    });
  }
}
