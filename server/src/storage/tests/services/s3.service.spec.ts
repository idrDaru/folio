import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { S3Service } from '../../services/s3.service';

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(),
}));

const getSignedUrlMock = jest.mocked(getSignedUrl);

function createConfigService(): ConfigService {
  const values: Record<string, string> = {
    TNC_STORAGE_S3_REGION: 'ap-southeast-1',
    TNC_STORAGE_S3_ACCESS_KEY_ID: 'access-key',
    TNC_STORAGE_S3_SECRET_ACCESS_KEY: 'secret-key',
    TNC_STORAGE_S3_DEFAULT_BUCKET: 'default-bucket',
  };

  return {
    getOrThrow: (key: string) => values[key],
  } as unknown as ConfigService;
}

describe('S3Service', () => {
  let service: S3Service;

  beforeEach(() => {
    service = new S3Service(createConfigService());
    getSignedUrlMock.mockReset();
  });

  afterEach(() => {
    service.destroy();
    jest.restoreAllMocks();
  });

  it('uploads an object to the default bucket', async () => {
    const send = jest.spyOn(service, 'send').mockResolvedValue({} as never);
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

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect((command as PutObjectCommand).input).toEqual({
      Bucket: 'default-bucket',
      Key: 'documents/example.txt',
      ContentType: 'text/plain',
      Body: body,
    });
  });

  it('deletes an object from a custom bucket', async () => {
    const send = jest.spyOn(service, 'send').mockResolvedValue({} as never);

    await expect(
      service.deleteObject({
        bucket: 'custom-bucket',
        key: 'documents/example.txt',
      }),
    ).resolves.toEqual({});

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect((command as DeleteObjectCommand).input).toEqual({
      Bucket: 'custom-bucket',
      Key: 'documents/example.txt',
    });
  });

  it('returns object metadata', async () => {
    const send = jest.spyOn(service, 'send').mockResolvedValue({
      ContentLength: 123,
      ContentType: 'application/pdf',
    } as never);

    await expect(
      service.getObjectMeta({ key: 'documents/example.pdf' }),
    ).resolves.toEqual({
      contentLength: 123,
      contentType: 'application/pdf',
    });

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(HeadObjectCommand);
    expect((command as HeadObjectCommand).input).toEqual({
      Bucket: 'default-bucket',
      Key: 'documents/example.pdf',
    });
  });

  it('downloads an object as a buffer', async () => {
    const body = Buffer.from('downloaded contents');
    const transformToByteArray = jest
      .fn()
      .mockResolvedValue(Uint8Array.from(body) as never);
    const send = jest.spyOn(service, 'send').mockResolvedValue({
      Body: { transformToByteArray },
    } as never);

    await expect(
      service.getObject({
        bucket: 'custom-bucket',
        key: 'documents/example.txt',
      }),
    ).resolves.toEqual(body);

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect((command as GetObjectCommand).input).toEqual({
      Bucket: 'custom-bucket',
      Key: 'documents/example.txt',
    });
    expect(transformToByteArray).toHaveBeenCalledTimes(1);
  });

  it('rejects an object response without a body', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(service, 'send').mockResolvedValue({} as never);

    await expect(
      service.getObject({ key: 'documents/example.txt' }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  it('generates a read presigned URL', async () => {
    getSignedUrlMock.mockResolvedValue('https://signed.test/read');

    await expect(
      service.getPresignedUrl({
        contentDisposition: 'attachment; filename="example.pdf"',
        expiresIn: 900,
        key: 'documents/example.pdf',
      }),
    ).resolves.toBe('https://signed.test/read');

    expect(getSignedUrlMock).toHaveBeenCalledTimes(1);
    expect(getSignedUrlMock.mock.calls[0][0]).toBe(service);
    const command = getSignedUrlMock.mock.calls[0][1];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect((command as GetObjectCommand).input).toEqual({
      Bucket: 'default-bucket',
      Key: 'documents/example.pdf',
      ResponseContentDisposition: 'attachment; filename="example.pdf"',
    });
    expect(getSignedUrlMock.mock.calls[0][2]).toEqual({ expiresIn: 900 });
  });

  it('initiates a multipart upload and signs every part', async () => {
    const send = jest.spyOn(service, 'send').mockResolvedValue({
      UploadId: 'upload-id',
    } as never);
    getSignedUrlMock
      .mockResolvedValueOnce('https://signed.test/part-1')
      .mockResolvedValueOnce('https://signed.test/part-2');

    await expect(
      service.generateMultipartUploadPresignedUrls({
        contentType: 'video/mp4',
        expiresIn: 1800,
        key: 'videos/example.mp4',
        partCount: 2,
      }),
    ).resolves.toEqual({
      bucket: 'default-bucket',
      presignedUrls: [
        'https://signed.test/part-1',
        'https://signed.test/part-2',
      ],
      uploadId: 'upload-id',
      uploadKey: 'videos/example.mp4',
    });

    const createCommand = send.mock.calls[0][0];
    expect(createCommand).toBeInstanceOf(CreateMultipartUploadCommand);
    expect((createCommand as CreateMultipartUploadCommand).input).toEqual({
      Bucket: 'default-bucket',
      Key: 'videos/example.mp4',
      ContentType: 'video/mp4',
    });

    expect(getSignedUrlMock).toHaveBeenCalledTimes(2);
    const firstPartCommand = getSignedUrlMock.mock.calls[0][1];
    const secondPartCommand = getSignedUrlMock.mock.calls[1][1];
    expect((firstPartCommand as UploadPartCommand).input).toEqual({
      Bucket: 'default-bucket',
      Key: 'videos/example.mp4',
      UploadId: 'upload-id',
      PartNumber: 1,
    });
    expect((secondPartCommand as UploadPartCommand).input).toEqual({
      Bucket: 'default-bucket',
      Key: 'videos/example.mp4',
      UploadId: 'upload-id',
      PartNumber: 2,
    });
    expect(getSignedUrlMock.mock.calls[0][2]).toEqual({ expiresIn: 1800 });
    expect(getSignedUrlMock.mock.calls[1][2]).toEqual({ expiresIn: 1800 });
  });

  it('rejects multipart initiation when S3 omits the upload ID', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(service, 'send').mockResolvedValue({} as never);

    await expect(
      service.generateMultipartUploadPresignedUrls({
        contentType: 'video/mp4',
        key: 'videos/example.mp4',
        partCount: 1,
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);

    expect(getSignedUrlMock).not.toHaveBeenCalled();
  });

  it('completes a multipart upload with the supplied parts', async () => {
    const send = jest.spyOn(service, 'send').mockResolvedValue({} as never);

    await expect(
      service.completeMultipartUpload({
        key: 'videos/example.mp4',
        uploadId: 'upload-id',
        multipartUpload: {
          parts: [
            { etag: '"etag-1"', partNumber: 1 },
            { etag: '"etag-2"', partNumber: 2 },
          ],
        },
      }),
    ).resolves.toEqual({});

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(CompleteMultipartUploadCommand);
    expect((command as CompleteMultipartUploadCommand).input).toEqual({
      Bucket: 'default-bucket',
      Key: 'videos/example.mp4',
      UploadId: 'upload-id',
      MultipartUpload: {
        Parts: [
          { ETag: '"etag-1"', PartNumber: 1 },
          { ETag: '"etag-2"', PartNumber: 2 },
        ],
      },
    });
  });

  it('aborts a multipart upload', async () => {
    const send = jest.spyOn(service, 'send').mockResolvedValue({} as never);

    await expect(
      service.abortMultipartUpload({
        key: 'videos/example.mp4',
        uploadId: 'upload-id',
      }),
    ).resolves.toEqual({});

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(AbortMultipartUploadCommand);
    expect((command as AbortMultipartUploadCommand).input).toEqual({
      Bucket: 'default-bucket',
      Key: 'videos/example.mp4',
      UploadId: 'upload-id',
    });
  });

  it('wraps AWS command failures in InternalServerErrorException', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest
      .spyOn(service, 'send')
      .mockRejectedValue(new Error('S3 unavailable') as never);

    await expect(
      service.uploadObject({
        body: Buffer.from('contents'),
        contentType: 'text/plain',
        key: 'documents/example.txt',
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});
