import { IsNotEmpty, IsUUID } from 'class-validator';

export class MultipartAbortDto {
  @IsNotEmpty()
  @IsUUID(4)
  readonly datasetId: string;
}
