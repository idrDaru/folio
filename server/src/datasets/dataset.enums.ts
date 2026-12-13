export enum DatasetEventKey {
  DATASET_UPLOADED = 'dataset.uploaded',
  DATASET_EXTRACTED = 'dataset.extracted',
  DATASET_CHUNKED = 'dataset.chunked',
  DATASET_EMBEDDED = 'dataset.embedded',
}

export enum DatasetType {
  PDF,
  VIDEO,
}

export enum DatasetState {
  UPLOADING,
  UPLOADED,
  PROCESSING,
  PROCESSED,
}
