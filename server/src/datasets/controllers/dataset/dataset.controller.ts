import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { DatasetService } from '../../services';
import {
  GetDatasetsDto,
  MultipartAbortDto,
  MultipartCompleteDto,
  MultipartPresignedUrlsDto,
} from './dtos';

@Controller('datasets')
export class DatasetController {
  constructor(private readonly datasetService: DatasetService) {}

  @Get()
  getDatasets(@Query() query: GetDatasetsDto) {
    return this.datasetService.getDatasets({
      page: query.page,
      take: query.take,
      search: query.search,
    });
  }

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

  @Delete(':datasetId')
  deleteDataset(@Param('datasetId', ParseUUIDPipe) datasetId: string) {
    return this.datasetService.deleteDataset({ datasetId });
  }
}
