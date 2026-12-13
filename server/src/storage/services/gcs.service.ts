import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { Storage } from '@google-cloud/storage';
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
import { getGcsExpirationTimestamp, unescapeMultilineConfig } from '../utils';

@Injectable()
export class GcsService extends Storage implements IStorageService {
  private readonly logger: Logger = new Logger(GcsService.name);
  private readonly defaultBucket: string;

  constructor(configService: ConfigService) {
    super({
      credentials: {
        project_id: configService.getOrThrow<string>('STORAGE_GCS_PROJECT_ID'),
        client_email: configService.getOrThrow<string>(
          'STORAGE_GCS_CLIENT_EMAIL',
        ),
        private_key: unescapeMultilineConfig(
          configService.getOrThrow<string>('STORAGE_GCS_PRIVATE_KEY'),
        ),
      },
    });

    this.defaultBucket = configService.getOrThrow<string>(
      'STORAGE_GCS_DEFAULT_BUCKET',
    );
  }

  private getXmlApiObjectUrl(bucket: string, key: string): string {
    const encodedKey = key.split('/').map(encodeURIComponent).join('/');
    const storageHostname = new URL(this.apiEndpoint).hostname;

    return `https://${bucket}.${storageHostname}/${encodedKey}`;
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  async uploadObject({
    body,
    contentType,
    key,
    bucket = this.defaultBucket,
  }: IUploadObjectProps): Promise<IUploadObject> {
    try {
      await this.bucket(bucket).file(key).save(body, { contentType });
      return { key, bucket };
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async deleteObject({
    bucket = this.defaultBucket,
    key,
  }: IDeleteObjectProps): Promise<IDeleteObject> {
    try {
      await this.bucket(bucket).file(key).delete({ ignoreNotFound: true });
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
    try {
      const [meta] = await this.bucket(bucket).file(key).getMetadata();
      const size = Number(meta.size);

      return {
        contentLength: !isNaN(size) ? size : undefined,
        contentType: meta.contentType,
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
    try {
      const [contents] = await this.bucket(bucket).file(key).download();
      return contents;
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async getPresignedUrl({
    key,
    bucket = this.defaultBucket,
    contentDisposition,
    expiresIn = 21600,
  }: IGetPresignedUrlProps): Promise<IGetPresignedUrl> {
    try {
      const [url] = await this.bucket(bucket)
        .file(key)
        .getSignedUrl({
          expires: getGcsExpirationTimestamp(expiresIn),
          action: 'read',
          responseDisposition: contentDisposition,
        });
      return url;
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async generateMultipartUploadPresignedUrls({
    contentType,
    key,
    partCount,
    bucket = this.defaultBucket,
    expiresIn = 21600,
  }: IGenerateMultipartUploadPresignedUrlsProps): Promise<IGenerateMultipartUploadPresignedUrls> {
    if (!Number.isInteger(partCount) || partCount < 1 || partCount > 10000) {
      throw new BadRequestException(
        'partCount must be an integer between 1 and 10000',
      );
    }

    if (!Number.isFinite(expiresIn) || expiresIn <= 0 || expiresIn > 604800) {
      throw new BadRequestException(
        'expiresIn must be between 1 and 604800 seconds',
      );
    }

    const expires = getGcsExpirationTimestamp(expiresIn);

    try {
      const file = this.bucket(bucket).file(key);
      const initiationUrl = `${this.getXmlApiObjectUrl(bucket, key)}?uploads`;

      const response = await this.storageTransport.authClient.request<string>({
        method: 'POST',
        url: initiationUrl,
        headers: {
          'Content-Length': '0',
          'Content-Type': contentType,
        },
        responseType: 'text',
      });

      const uploadId = response.data
        .match(/<UploadId>([^<]+)<\/UploadId>/)?.[1]
        ?.trim();

      if (!uploadId) {
        throw new Error('GCS did not return a multipart upload ID');
      }

      const presignedUrls: Array<string> = [];

      for (let partNumber = 1; partNumber <= partCount; partNumber++) {
        const [url] = await file.getSignedUrl({
          action: 'write',
          version: 'v4',
          expires,
          queryParams: {
            partNumber: partNumber.toString(),
            uploadId,
          },
        });

        presignedUrls.push(url);
      }

      return { bucket, presignedUrls, uploadId, uploadKey: key };
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }

  async completeMultipartUpload({
    key,
    bucket = this.defaultBucket,
    multipartUpload,
    uploadId,
  }: ICompleteMultipartUploadProps): Promise<ICompleteMultipartUpload> {
    if (!uploadId.trim()) {
      throw new BadRequestException('uploadId must not be empty');
    }

    if (multipartUpload.parts.length === 0) {
      throw new BadRequestException('parts must not be empty');
    }

    const parts = [...multipartUpload.parts].sort(
      (left, right) => left.partNumber - right.partNumber,
    );
    const body = `<CompleteMultipartUpload>${parts
      .map(
        (part) =>
          `<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${this.escapeXml(part.etag)}</ETag></Part>`,
      )
      .join('')}</CompleteMultipartUpload>`;

    try {
      await this.storageTransport.authClient.request<string>({
        method: 'POST',
        url: `${this.getXmlApiObjectUrl(bucket, key)}?uploadId=${encodeURIComponent(uploadId)}`,
        headers: {
          'Content-Length': Buffer.byteLength(body).toString(),
          'Content-Type': 'application/xml',
        },
        body,
        responseType: 'text',
      });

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
    if (!uploadId.trim()) {
      throw new BadRequestException('uploadId must not be empty');
    }

    try {
      await this.storageTransport.authClient.request<string>({
        method: 'DELETE',
        url: `${this.getXmlApiObjectUrl(bucket, key)}?uploadId=${encodeURIComponent(uploadId)}`,
        headers: {
          'Content-Length': '0',
        },
        responseType: 'text',
      });

      return {};
    } catch (error) {
      this.logger.error(error);
      throw new InternalServerErrorException();
    }
  }
}
