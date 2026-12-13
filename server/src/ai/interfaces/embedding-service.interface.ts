export interface IEmbeddingService {
  /**
   *
   */
  embedContent: (props: IEmbedContentProps) => Promise<IEmbedContent>;
}

export interface IEmbedContentProps {
  model?: string;
  input: string[];
}

export interface IEmbedContent {
  vector: number[][];
}
