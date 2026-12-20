export interface IProcessorService {
  process(): Promise<unknown>;
}

export interface ProcessedDataset {
  sourceType: '';
  segments: {}[];
}
