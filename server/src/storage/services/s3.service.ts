import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IAbortMultipartUpload,
  IAbortMultipartUploadProps,
  ICompleteMultipartUpload,
  ICompleteMultipartUploadProps,
  IDeleteObject,
  IDeleteObjectProps,
  IGenerateMultipartUploadPresignedUrls,
  IGenerateMultipartUploadPresignedUrlsProps,
  IGetObject,
  IGetObjectMeta,
  IGetObjectMetaProps,
  IGetObjectProps,
  IGetPresignedUrl,
  IGetPresignedUrlProps,
  IStorageService,
  IUploadObject,
  IUploadObjectProps,
} from '../interfaces/service.interface';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class S3Service extends S3Client implements IStorageService {
  private readonly logger = new Logger(S3Service.name);
  private readonly defaultBucket: string;

  constructor(configService: ConfigService) {
    super({
      region: configService.getOrThrow<string>('STORAGE_S3_REGION'),
      credentials: {
        accessKeyId: configService.getOrThrow<string>(
          'STORAGE_S3_ACCESS_KEY_ID',
        ),
        secretAccessKey: configService.getOrThrow<string>(
          'STORAGE_S3_SECRET_ACCESS_KEY',
        ),
      },
    });
    this.defaultBucket = configService.getOrThrow('STORAGE_S3_DEFAULT_BUCKET');
  }

  async uploadObject({
    bucket = this.defaultBucket,
    body,
    contentType,
    key,
  }: IUploadObjectProps): Promise<IUploadObject> {
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      Body: body,
    });

    try {
      await this.send(command);
      return { key, bucket };
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async deleteObject({
    key,
    bucket = this.defaultBucket,
  }: IDeleteObjectProps): Promise<IDeleteObject> {
    const command = new DeleteObjectCommand({ Bucket: bucket, Key: key });

    try {
      await this.send(command);
      return {};
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async getObjectMeta({
    bucket = this.defaultBucket,
    key,
  }: IGetObjectMetaProps): Promise<IGetObjectMeta> {
    const command = new HeadObjectCommand({ Bucket: bucket, Key: key });

    try {
      const meta = await this.send(command);
      return {
        contentLength: meta.ContentLength,
        contentType: meta.ContentType,
      };
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async getObject({
    bucket = this.defaultBucket,
    key,
  }: IGetObjectProps): Promise<IGetObject> {
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });

    try {
      const object = await this.send(command);

      if (!object.Body) {
        throw new Error('S3 did not return an object body');
      }

      return Buffer.from(await object.Body.transformToByteArray());
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async getPresignedUrl({
    key,
    contentDisposition,
    bucket = this.defaultBucket,
    expiresIn = 21600,
  }: IGetPresignedUrlProps): Promise<IGetPresignedUrl> {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: contentDisposition,
    });

    return await getSignedUrl(this, command, { expiresIn });
  }

  async generateMultipartUploadPresignedUrls({
    contentType,
    key,
    partCount,
    bucket = this.defaultBucket,
    expiresIn = 21600,
  }: IGenerateMultipartUploadPresignedUrlsProps): Promise<IGenerateMultipartUploadPresignedUrls> {
    const multipartCommand = new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    });
    const multipart = await this.send(multipartCommand);

    const uploadId = multipart.UploadId;

    if (!uploadId) {
      this.logger.error(
        'Failed to retrieve upload ID from S3 multipart upload',
      );
      throw new InternalServerErrorException();
    }

    const presignedUrls: Array<string> = [];

    for (let i = 1; i <= partCount; i++) {
      const uploadPartCommand = new UploadPartCommand({
        Bucket: bucket,
        Key: key,
        UploadId: uploadId,
        PartNumber: i,
      });

      const presignedUrl = await getSignedUrl(this, uploadPartCommand, {
        expiresIn,
      });

      presignedUrls.push(presignedUrl);
    }

    return {
      uploadId: uploadId,
      bucket: bucket,
      presignedUrls: presignedUrls,
      uploadKey: key,
    };
  }

  async completeMultipartUpload({
    key,
    bucket = this.defaultBucket,
    multipartUpload,
    uploadId,
  }: ICompleteMultipartUploadProps): Promise<ICompleteMultipartUpload> {
    const command = new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      MultipartUpload: {
        Parts: multipartUpload.parts.map((part) => ({
          ETag: part.etag,
          PartNumber: part.partNumber,
        })),
      },
      UploadId: uploadId,
    });

    try {
      await this.send(command);
      return {};
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async abortMultipartUpload({
    key,
    uploadId,
    bucket = this.defaultBucket,
  }: IAbortMultipartUploadProps): Promise<IAbortMultipartUpload> {
    const command = new AbortMultipartUploadCommand({
      Bucket: bucket,
      UploadId: uploadId,
      Key: key,
    });

    try {
      await this.send(command);
      return {};
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }
}
