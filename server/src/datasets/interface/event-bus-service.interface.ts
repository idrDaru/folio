import { DatasetEventKey, DatasetType } from '../dataset.enums';

export interface IDatasetEventBusPayloadMap {
  [DatasetEventKey.DATASET_UPLOADED]: IDatasetUploadedEvent;
  [DatasetEventKey.DATASET_EXTRACTED]: IDatasetExtractedEvent;
  [DatasetEventKey.DATASET_CHUNKED]: IDatasetChunkedEvent;
  [DatasetEventKey.DATASET_EMBEDDED]: IDatasetEmbeddedEvent;
}

export interface IDatasetUploadedEvent {
  src: string;
  type: DatasetType;
}

export interface IDatasetExtractedEvent {}

export interface IDatasetChunkedEvent {}

export interface IDatasetEmbeddedEvent {}
