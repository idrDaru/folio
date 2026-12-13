import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

class MultipartCompletePartDto {
  @IsNotEmpty()
  @IsString()
  readonly etag: string;

  @IsNotEmpty()
  @IsInt()
  @Min(1)
  readonly partNumber: number;
}

export class MultipartCompleteDto {
  @IsString()
  @IsUUID(4)
  readonly datasetId: string;

  @IsNotEmpty()
  @Type(() => MultipartCompletePartDto)
  @ValidateNested({ each: true })
  readonly parts: MultipartCompletePartDto[];
}
