import { DatasetType } from '../dataset.enums';

export const MimeTypeToDatasetType: Readonly<
  Partial<Record<string, DatasetType>>
> = {
  'application/pdf': DatasetType.PDF,
  'video/mp4': DatasetType.VIDEO,
  'video/webm': DatasetType.VIDEO,
  'video/quicktime': DatasetType.VIDEO,
};
