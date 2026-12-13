import { createHash, randomUUID } from 'node:crypto';
import { InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { S3Service } from '../../src/storage/services/s3.service';

const RUN_INTEGRATION_TESTS = process.env.RUN_S3_INTEGRATION_TESTS === 'true';
const REQUIRED_ENV = [
  'STORAGE_S3_REGION',
  'STORAGE_S3_ACCESS_KEY_ID',
  'STORAGE_S3_SECRET_ACCESS_KEY',
  'STORAGE_S3_INTEGRATION_BUCKET',
] as const;

const describeIntegration = RUN_INTEGRATION_TESTS ? describe : describe.skip;

describeIntegration('S3Service integration', () => {
  let service: S3Service;
  let bucket: string;
  const objectsToDelete = new Set<string>();
  const uploadsToAbort = new Map<string, string>();

  jest.setTimeout(120_000);

  beforeAll(() => {
    const missing = REQUIRED_ENV.filter((key) => !process.env[key]);

    if (missing.length > 0) {
      throw new Error(
        'Missing S3 integration environment variables: ' + missing.join(', '),
      );
    }

    const configService = {
      getOrThrow: (key: string) => {
        const environmentKey =
          key === 'STORAGE_S3_DEFAULT_BUCKET'
            ? 'STORAGE_S3_INTEGRATION_BUCKET'
            : key;
        const value = process.env[environmentKey];

        if (!value) {
          throw new Error('Missing environment variable: ' + environmentKey);
        }

        return value;
      },
    } as unknown as ConfigService;

    bucket = process.env.STORAGE_S3_INTEGRATION_BUCKET as string;
    service = new S3Service(configService);
  });

  afterEach(async () => {
    let cleanupError: unknown;

    for (const [uploadId, key] of uploadsToAbort) {
      try {
        await service.abortMultipartUpload({ bucket, key, uploadId });
      } catch (error) {
        cleanupError ??= error;
      }
    }
    uploadsToAbort.clear();

    for (const key of objectsToDelete) {
      try {
        await service.deleteObject({ bucket, key });
      } catch (error) {
        cleanupError ??= error;
      }
    }
    objectsToDelete.clear();
    jest.restoreAllMocks();

    if (cleanupError) {
      throw cleanupError;
    }
  });

  afterAll(() => {
    service?.destroy();
  });

  function createKey(suffix: string): string {
    return 'integration/s3-service/' + randomUUID() + '/' + suffix;
  }

  async function uploadPart(url: string, body: Buffer): Promise<string> {
    const response = await fetch(url, {
      method: 'PUT',
      body: body as unknown as BodyInit,
    });

    if (!response.ok) {
      throw new Error(
        'Part upload failed with ' +
          response.status +
          ': ' +
          (await response.text()),
      );
    }

    const etag = response.headers.get('etag');

    if (!etag) {
      throw new Error('S3 part upload response did not include an ETag');
    }

    return etag;
  }

  async function downloadObject(key: string): Promise<Buffer> {
    const url = await service.getPresignedUrl({
      bucket,
      expiresIn: 300,
      key,
    });
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        'Object download failed with ' +
          response.status +
          ': ' +
          (await response.text()),
      );
    }

    return Buffer.from(await response.arrayBuffer());
  }

  it('uploads, reads metadata, downloads, and deletes an object', async () => {
    const key = createKey('object.txt');
    const body = Buffer.from('S3Service integration test');
    objectsToDelete.add(key);

    await service.uploadObject({
      body,
      bucket,
      contentType: 'text/plain',
      key,
    });

    await expect(service.getObjectMeta({ bucket, key })).resolves.toEqual({
      contentLength: body.length,
      contentType: 'text/plain',
    });
    await expect(service.getObject({ bucket, key })).resolves.toEqual(body);
    await expect(downloadObject(key)).resolves.toEqual(body);
  });

  it('uploads parts through signed URLs and completes the upload', async () => {
    const key = createKey('multipart.bin');
    const firstPart = Buffer.alloc(5 * 1024 * 1024, 0x61);
    const finalPart = Buffer.from('final-part');
    const expectedBody = Buffer.concat([firstPart, finalPart]);
    objectsToDelete.add(key);

    const multipart = await service.generateMultipartUploadPresignedUrls({
      bucket,
      contentType: 'application/octet-stream',
      expiresIn: 300,
      key,
      partCount: 2,
    });
    uploadsToAbort.set(multipart.uploadId, key);

    const etags = await Promise.all([
      uploadPart(multipart.presignedUrls[0], firstPart),
      uploadPart(multipart.presignedUrls[1], finalPart),
    ]);

    await service.completeMultipartUpload({
      bucket,
      key,
      uploadId: multipart.uploadId,
      multipartUpload: {
        parts: [
          { etag: etags[0], partNumber: 1 },
          { etag: etags[1], partNumber: 2 },
        ],
      },
    });
    uploadsToAbort.delete(multipart.uploadId);

    const metadata = await service.getObjectMeta({ bucket, key });
    expect(metadata).toEqual({
      contentLength: expectedBody.length,
      contentType: 'application/octet-stream',
    });

    const downloaded = await downloadObject(key);
    expect(createHash('sha256').update(downloaded).digest('hex')).toBe(
      createHash('sha256').update(expectedBody).digest('hex'),
    );
  });

  it('aborts an initiated multipart upload', async () => {
    const key = createKey('aborted.bin');
    objectsToDelete.add(key);

    const multipart = await service.generateMultipartUploadPresignedUrls({
      bucket,
      contentType: 'application/octet-stream',
      expiresIn: 300,
      key,
      partCount: 1,
    });
    uploadsToAbort.set(multipart.uploadId, key);

    const etag = await uploadPart(
      multipart.presignedUrls[0],
      Buffer.from('part that will be aborted'),
    );

    await expect(
      service.abortMultipartUpload({
        bucket,
        key,
        uploadId: multipart.uploadId,
      }),
    ).resolves.toEqual({});
    uploadsToAbort.delete(multipart.uploadId);

    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await expect(
      service.completeMultipartUpload({
        bucket,
        key,
        uploadId: multipart.uploadId,
        multipartUpload: {
          parts: [{ etag, partNumber: 1 }],
        },
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});
