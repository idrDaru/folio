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

export interface IGetDatasetsProps {
  page?: number;
  take?: number;
  search?: string;
}

export interface IGetDatasets {
  data: Array<{
    id: string;
    createdAt: Date;
    fileName: string;
    type: string;
    src?: string | null;
    fileSize: number;
  }>;
  meta: {
    total: number;
    lastPage: number;
    currentPage: number;
    perPage: number;
    prev: number | null;
    next: number | null;
  };
}

export interface IDeleteDataset {
  datasetId: string;
}
