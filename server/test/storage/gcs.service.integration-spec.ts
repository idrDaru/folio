import { createHash, randomUUID } from 'crypto';
import { InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { GcsService } from '../../src/storage/services/gcs.service';

const RUN_INTEGRATION_TESTS = process.env.RUN_GCS_INTEGRATION_TESTS === 'true';
const REQUIRED_ENV = [
  'STORAGE_GCS_PROJECT_ID',
  'STORAGE_GCS_CLIENT_EMAIL',
  'STORAGE_GCS_PRIVATE_KEY',
  'STORAGE_GCS_INTEGRATION_BUCKET',
] as const;

const describeIntegration = RUN_INTEGRATION_TESTS ? describe : describe.skip;

describeIntegration('GcsService integration', () => {
  let service: GcsService;
  let bucket: string;
  const objectsToDelete = new Set<string>();
  const uploadsToAbort = new Map<string, string>();

  jest.setTimeout(300_000);

  beforeAll(() => {
    const missing = REQUIRED_ENV.filter((key) => !process.env[key]);

    if (missing.length > 0) {
      throw new Error(
        'Missing GCS integration environment variables: ' + missing.join(', '),
      );
    }

    const configService = {
      getOrThrow: (key: string) => {
        const environmentKey =
          key === 'STORAGE_GCS_DEFAULT_BUCKET'
            ? 'STORAGE_GCS_INTEGRATION_BUCKET'
            : key;
        const value = process.env[environmentKey];

        if (!value) {
          throw new Error('Missing environment variable: ' + environmentKey);
        }

        return value;
      },
    } as unknown as ConfigService;

    bucket = process.env.STORAGE_GCS_INTEGRATION_BUCKET as string;
    service = new GcsService(configService);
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

  function createKey(suffix: string): string {
    return 'integration/gcs-service/' + randomUUID() + '/' + suffix;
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
      throw new Error('GCS part upload response did not include an ETag');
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
    const body = Buffer.from('GcsService integration test');

    await service.uploadObject({
      body,
      bucket,
      contentType: 'text/plain',
      key,
    });
    objectsToDelete.add(key);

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
    objectsToDelete.add(key);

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
