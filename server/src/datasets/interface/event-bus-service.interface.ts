import { DatasetEventKey, DatasetType } from '../dataset.enums';

export interface IDatasetEventBusPayloadMap {
  [DatasetEventKey.DATASET_UPLOADED]: IDatasetUploadedEvent;
  [DatasetEventKey.DATASET_DELETED]: IDatasetDeletedEvent;
}

export interface IDatasetUploadedEvent {
  datasetId: string;
  src: string;
  type: DatasetType;
}

export interface IDatasetDeletedEvent {
  datasetId: string;
}
