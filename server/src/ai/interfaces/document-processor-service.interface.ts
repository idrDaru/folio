import { DatasetType } from '../../datasets/dataset.enums';

export interface IProcessDatasetProps {
  datasetId: string;
  src: string;
  type: DatasetType;
}
