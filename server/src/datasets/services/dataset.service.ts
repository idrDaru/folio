import { Inject, Injectable } from '@nestjs/common';
import { EventBusService } from './event-bus.service';
import { STORAGE_SERVICE_TOKEN } from '../../storage/storage.constants';
import type { IStorageService } from '../../storage/interfaces/service.interface';
import {
  IAbortMultipartUploadProps,
  ICompleteMultipartUploadProps,
  IGenerateMultipartUploadPresignedUrls,
  IGenerateMultipartUploadPresignedUrlsProps,
} from '../interface/dataset-service.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { randomUUID } from 'crypto';
import { DatasetChunkSize } from '../dataset.constants';
import { DatasetEventKey, DatasetType } from '../dataset.enums';
import { MimeTypeToDatasetType } from '../helpers';

@Injectable()
export class DatasetService {
  constructor(
    private readonly eventBus: EventBusService,
    @Inject(STORAGE_SERVICE_TOKEN)
    private readonly storageService: IStorageService,
    private readonly prisma: PrismaService,
  ) {}

  async generateMultipartUploadPresignedUrls({
    fileMimeType,
    fileName,
    fileSize,
  }: IGenerateMultipartUploadPresignedUrlsProps): Promise<IGenerateMultipartUploadPresignedUrls> {
    const key = `dataset/${randomUUID()}/${encodeURIComponent(fileName)}`;
    const partCount: number = Math.ceil(fileSize / DatasetChunkSize);
    const multipart =
      await this.storageService.generateMultipartUploadPresignedUrls({
        contentType: fileMimeType,
        key: key,
        partCount: partCount,
      });
    const type = MimeTypeToDatasetType[fileMimeType];
    const dataset = await this.prisma.dataset.create({
      data: {
        key,
        fileName,
        uploadId: multipart.uploadId,
        type: type ?? '',
      },
    });

    return { datasetId: dataset.id, presignedUrls: multipart.presignedUrls };
  }

  async completeMultipartUpload({
    datasetId,
    parts,
  }: ICompleteMultipartUploadProps): Promise<void> {
    const dataset = await this.prisma.$transaction(async (tx) => {
      const dataset = await tx.dataset.findUniqueOrThrow({
        where: { id: datasetId },
        select: { id: true, uploadId: true, key: true },
      });

      await this.storageService.completeMultipartUpload({
        key: dataset.key,
        multipartUpload: {
          parts: parts.map((part) => ({
            etag: part.etag,
            partNumber: part.partNumber,
          })),
        },
        uploadId: dataset.uploadId!,
      });

      const updatedDataset = await tx.dataset.update({
        where: { id: dataset.id },
        data: { uploadId: null },
        select: { key: true, type: true },
      });

      return { key: updatedDataset.key, type: updatedDataset.type };
    });

    const src = await this.storageService.getPresignedUrl({ key: dataset.key });

    this.eventBus.emit(DatasetEventKey.DATASET_UPLOADED, {
      src,
      type: dataset.type as unknown as DatasetType,
    });
  }

  async abortMultipartUpload({
    datasetId,
  }: IAbortMultipartUploadProps): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const dataset = await tx.dataset.findUniqueOrThrow({
        where: { id: datasetId, uploadId: { not: null } },
        select: { key: true, uploadId: true, id: true },
      });
      await this.storageService.abortMultipartUpload({
        key: dataset.key,
        uploadId: dataset.uploadId!,
      });
      await tx.dataset.delete({ where: { id: dataset.id } });
    });
  }
}
