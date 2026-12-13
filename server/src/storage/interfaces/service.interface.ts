export interface IStorageService {
  /** */
  uploadObject: (props: IUploadObjectProps) => Promise<IUploadObject>;

  /** */
  deleteObject: (props: IDeleteObjectProps) => Promise<IDeleteObject>;

  /** */
  getObjectMeta: (props: IGetObjectMetaProps) => Promise<IGetObjectMeta>;

  /** */
  getObject: (props: IGetObjectProps) => Promise<IGetObject>;

  /** */
  getPresignedUrl: (props: IGetPresignedUrlProps) => Promise<IGetPresignedUrl>;

  /** */
  generateMultipartUploadPresignedUrls: (
    props: IGenerateMultipartUploadPresignedUrlsProps,
  ) => Promise<IGenerateMultipartUploadPresignedUrls>;

  /** */
  completeMultipartUpload: (
    props: ICompleteMultipartUploadProps,
  ) => Promise<ICompleteMultipartUpload>;

  /** */
  abortMultipartUpload: (
    props: IAbortMultipartUploadProps,
  ) => Promise<IAbortMultipartUpload>;
}

export interface ISharedDefaultOverridable {
  /**
   * @description custom bucket
   */
  bucket?: string;
}

export interface IGenerateMultipartUploadPresignedUrlsProps extends ISharedDefaultOverridable {
  /** */
  key: string;

  /** */
  contentType: string;

  /** */
  partCount: number;

  /**
   * @description custom presigned url expire time in **seconds**
   *
   * @default 21600
   */
  expiresIn?: number;
}
export interface IGenerateMultipartUploadPresignedUrls {
  uploadId: string;
  uploadKey: string;
  presignedUrls: Array<string>;
  bucket: string;
}

export interface IUploadObjectProps extends ISharedDefaultOverridable {
  key: string;
  contentType: string;
  body: Buffer | Uint8Array;
}

export interface IUploadObject {
  bucket: string;
  key: string;
}

export interface IGetPresignedUrlProps extends ISharedDefaultOverridable {
  key: string;

  /**
   * @description custom presigned url expire time in **seconds**
   *
   * @default 21600
   */
  expiresIn?: number;

  /** */
  contentDisposition?: string;
}
export type IGetPresignedUrl = string;

export interface ICompleteMultipartUploadProps extends ISharedDefaultOverridable {
  key: string;
  uploadId: string;
  multipartUpload: { parts: Array<{ etag: string; partNumber: number }> };
}

export interface ICompleteMultipartUpload {}

export interface IAbortMultipartUploadProps extends ISharedDefaultOverridable {
  key: string;
  uploadId: string;
}

export interface IAbortMultipartUpload {}

export interface IDeleteObjectProps extends ISharedDefaultOverridable {
  key: string;
}

export interface IDeleteObject {}

export interface IGetObjectMetaProps extends ISharedDefaultOverridable {
  key: string;
}
export interface IGetObjectMeta {
  contentLength?: number;
  contentType?: string;
}

export interface IGetObjectProps extends ISharedDefaultOverridable {
  key: string;
}

export type IGetObject = Buffer;
