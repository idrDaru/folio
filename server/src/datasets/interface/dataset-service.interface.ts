export interface IGenerateMultipartUploadPresignedUrlsProps {
  fileName: string;
  fileSize: number;
  fileMimeType: string;
}
export interface IGenerateMultipartUploadPresignedUrls {
  datasetId: string;
  presignedUrls: Array<string>;
}

export interface ICompleteMultipartUploadProps {
  datasetId: string;
  parts: { partNumber: number; etag: string }[];
}

export interface IAbortMultipartUploadProps {
  datasetId: string;
}
