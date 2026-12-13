import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { GcsService } from '../../services/gcs.service';

function createConfigService(): ConfigService {
  const values: Record<string, string> = {
    STORAGE_GCS_PROJECT_ID: 'test-project',
    STORAGE_GCS_CLIENT_EMAIL: 'storage@test-project.iam.gserviceaccount.com',
    STORAGE_GCS_PRIVATE_KEY: 'private-key\\nsecond-line',
    STORAGE_GCS_DEFAULT_BUCKET: 'default-bucket',
  };

  return {
    getOrThrow: (key: string) => values[key],
  } as unknown as ConfigService;
}

describe('GcsService', () => {
  let service: GcsService;

  beforeEach(() => {
    service = new GcsService(createConfigService());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function mockFile(fileMethods: Record<string, unknown>) {
    const file = jest.fn().mockReturnValue(fileMethods);
    const bucket = jest
      .spyOn(service, 'bucket')
      .mockReturnValue({ file } as never);

    return { bucket, file };
  }

  it('uploads an object to the default bucket', async () => {
    const save = jest.fn().mockResolvedValue(undefined as never);
    const { bucket, file } = mockFile({ save });
    const body = Buffer.from('contents');

    await expect(
      service.uploadObject({
        body,
        contentType: 'text/plain',
        key: 'documents/example.txt',
      }),
    ).resolves.toEqual({
      bucket: 'default-bucket',
      key: 'documents/example.txt',
    });

    expect(bucket).toHaveBeenCalledWith('default-bucket');
    expect(file).toHaveBeenCalledWith('documents/example.txt');
    expect(save).toHaveBeenCalledWith(body, { contentType: 'text/plain' });
  });

  it('deletes an object from a custom bucket', async () => {
    const deleteFile = jest.fn().mockResolvedValue(undefined as never);
    const { bucket, file } = mockFile({ delete: deleteFile });

    await expect(
      service.deleteObject({
        bucket: 'custom-bucket',
        key: 'documents/example.txt',
      }),
    ).resolves.toEqual({});

    expect(bucket).toHaveBeenCalledWith('custom-bucket');
    expect(file).toHaveBeenCalledWith('documents/example.txt');
    expect(deleteFile).toHaveBeenCalledTimes(1);
  });

  it('returns normalized object metadata', async () => {
    const getMetadata = jest.fn().mockResolvedValue([
      {
        contentType: 'application/pdf',
        size: '123',
      },
    ] as never);
    const { file } = mockFile({ getMetadata });

    await expect(
      service.getObjectMeta({ key: 'documents/example.pdf' }),
    ).resolves.toEqual({
      contentLength: 123,
      contentType: 'application/pdf',
    });

    expect(file).toHaveBeenCalledWith('documents/example.pdf');
    expect(getMetadata).toHaveBeenCalledTimes(1);
  });

  it('downloads an object as a buffer', async () => {
    const body = Buffer.from('downloaded contents');
    const download = jest.fn().mockResolvedValue([body] as never);
    const { bucket, file } = mockFile({ download });

    await expect(
      service.getObject({
        bucket: 'custom-bucket',
        key: 'documents/example.txt',
      }),
    ).resolves.toEqual(body);

    expect(bucket).toHaveBeenCalledWith('custom-bucket');
    expect(file).toHaveBeenCalledWith('documents/example.txt');
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('wraps object download failures in InternalServerErrorException', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const download = jest
      .fn()
      .mockRejectedValue(new Error('GCS unavailable') as never);
    mockFile({ download });

    await expect(
      service.getObject({ key: 'documents/example.txt' }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  it('generates a read signed URL with an absolute expiration timestamp', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    const getSignedUrl = jest
      .fn()
      .mockResolvedValue(['https://signed.test/read'] as never);
    const { file } = mockFile({ getSignedUrl });

    await expect(
      service.getPresignedUrl({
        contentDisposition: 'attachment; filename="example.pdf"',
        expiresIn: 900,
        key: 'documents/example.pdf',
      }),
    ).resolves.toBe('https://signed.test/read');

    expect(file).toHaveBeenCalledWith('documents/example.pdf');
    expect(getSignedUrl).toHaveBeenCalledWith({
      action: 'read',
      expires: 1_700_000_900_000,
      responseDisposition: 'attachment; filename="example.pdf"',
    });
  });

  it('initiates a multipart upload and signs every part', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    const getSignedUrl = jest
      .fn()
      .mockResolvedValueOnce(['https://signed.test/part-1'] as never)
      .mockResolvedValueOnce(['https://signed.test/part-2'] as never);
    const { bucket, file } = mockFile({ getSignedUrl });
    const request = jest
      .spyOn(service.storageTransport.authClient, 'request')
      .mockResolvedValue({
        data: '<InitiateMultipartUploadResult><UploadId>upload-id</UploadId></InitiateMultipartUploadResult>',
      } as never);

    await expect(
      service.generateMultipartUploadPresignedUrls({
        bucket: 'custom-bucket',
        contentType: 'video/mp4',
        expiresIn: 1800,
        key: 'videos/example video.mp4',
        partCount: 2,
      }),
    ).resolves.toEqual({
      bucket: 'custom-bucket',
      presignedUrls: [
        'https://signed.test/part-1',
        'https://signed.test/part-2',
      ],
      uploadId: 'upload-id',
      uploadKey: 'videos/example video.mp4',
    });

    expect(bucket).toHaveBeenCalledWith('custom-bucket');
    expect(file).toHaveBeenCalledWith('videos/example video.mp4');
    expect(request).toHaveBeenCalledWith({
      method: 'POST',
      url: 'https://custom-bucket.storage.googleapis.com/videos/example%20video.mp4?uploads',
      headers: {
        'Content-Length': '0',
        'Content-Type': 'video/mp4',
      },
      responseType: 'text',
    });
    expect(getSignedUrl).toHaveBeenNthCalledWith(1, {
      action: 'write',
      expires: 1_700_001_800_000,
      queryParams: {
        partNumber: '1',
        uploadId: 'upload-id',
      },
      version: 'v4',
    });
    expect(getSignedUrl).toHaveBeenNthCalledWith(2, {
      action: 'write',
      expires: 1_700_001_800_000,
      queryParams: {
        partNumber: '2',
        uploadId: 'upload-id',
      },
      version: 'v4',
    });
  });

  it.each([0, 1.5, 10_001])(
    'rejects invalid multipart part count %s before calling GCS',
    async (partCount) => {
      const bucket = jest.spyOn(service, 'bucket');
      const request = jest.spyOn(
        service.storageTransport.authClient,
        'request',
      );

      await expect(
        service.generateMultipartUploadPresignedUrls({
          contentType: 'video/mp4',
          key: 'videos/example.mp4',
          partCount,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(bucket).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
    },
  );

  it.each([0, Number.NaN, 604_801])(
    'rejects invalid multipart expiration %s before calling GCS',
    async (expiresIn) => {
      const bucket = jest.spyOn(service, 'bucket');
      const request = jest.spyOn(
        service.storageTransport.authClient,
        'request',
      );

      await expect(
        service.generateMultipartUploadPresignedUrls({
          contentType: 'video/mp4',
          expiresIn,
          key: 'videos/example.mp4',
          partCount: 1,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(bucket).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
    },
  );

  it('rejects multipart initiation when GCS omits the upload ID', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const getSignedUrl = jest.fn();
    mockFile({ getSignedUrl });
    jest
      .spyOn(service.storageTransport.authClient, 'request')
      .mockResolvedValue({
        data: '<InitiateMultipartUploadResult />',
      } as never);

    await expect(
      service.generateMultipartUploadPresignedUrls({
        contentType: 'video/mp4',
        key: 'videos/example.mp4',
        partCount: 1,
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);

    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it('sorts and XML-escapes parts before completing a multipart upload', async () => {
    const request = jest
      .spyOn(service.storageTransport.authClient, 'request')
      .mockResolvedValue({ data: '' } as never);
    const parts = [
      { etag: '"second&"', partNumber: 2 },
      { etag: '"first<"', partNumber: 1 },
    ];
    const expectedBody =
      '<CompleteMultipartUpload>' +
      '<Part><PartNumber>1</PartNumber><ETag>&quot;first&lt;&quot;</ETag></Part>' +
      '<Part><PartNumber>2</PartNumber><ETag>&quot;second&amp;&quot;</ETag></Part>' +
      '</CompleteMultipartUpload>';

    await expect(
      service.completeMultipartUpload({
        bucket: 'custom-bucket',
        key: 'videos/example video.mp4',
        multipartUpload: { parts },
        uploadId: 'upload/id+value',
      }),
    ).resolves.toEqual({});

    expect(parts).toEqual([
      { etag: '"second&"', partNumber: 2 },
      { etag: '"first<"', partNumber: 1 },
    ]);
    expect(request).toHaveBeenCalledWith({
      method: 'POST',
      url: 'https://custom-bucket.storage.googleapis.com/videos/example%20video.mp4?uploadId=upload%2Fid%2Bvalue',
      headers: {
        'Content-Length': Buffer.byteLength(expectedBody).toString(),
        'Content-Type': 'application/xml',
      },
      body: expectedBody,
      responseType: 'text',
    });
  });

  it('rejects an empty upload ID or part list before completing an upload', async () => {
    const request = jest.spyOn(service.storageTransport.authClient, 'request');

    await expect(
      service.completeMultipartUpload({
        key: 'videos/example.mp4',
        multipartUpload: {
          parts: [{ etag: '"etag"', partNumber: 1 }],
        },
        uploadId: ' ',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.completeMultipartUpload({
        key: 'videos/example.mp4',
        multipartUpload: { parts: [] },
        uploadId: 'upload-id',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(request).not.toHaveBeenCalled();
  });

  it('aborts a multipart upload', async () => {
    const request = jest
      .spyOn(service.storageTransport.authClient, 'request')
      .mockResolvedValue({ data: '' } as never);

    await expect(
      service.abortMultipartUpload({
        bucket: 'custom-bucket',
        key: 'videos/example video.mp4',
        uploadId: 'upload/id+value',
      }),
    ).resolves.toEqual({});

    expect(request).toHaveBeenCalledWith({
      method: 'DELETE',
      url: 'https://custom-bucket.storage.googleapis.com/videos/example%20video.mp4?uploadId=upload%2Fid%2Bvalue',
      headers: {
        'Content-Length': '0',
      },
      responseType: 'text',
    });
  });

  it('wraps GCS failures in InternalServerErrorException', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const save = jest
      .fn()
      .mockRejectedValue(new Error('GCS unavailable') as never);
    mockFile({ save });

    await expect(
      service.uploadObject({
        body: Buffer.from('contents'),
        contentType: 'text/plain',
        key: 'documents/example.txt',
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});
