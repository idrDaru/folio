import { IsIn, IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';
import { MimeTypeToDatasetType } from '../../../helpers';

export class MultipartPresignedUrlsDto {
  @IsNotEmpty()
  @IsString()
  readonly fileName: string;

  @IsNotEmpty()
  @IsString()
  @IsIn(Object.keys(MimeTypeToDatasetType))
  readonly fileMimeType: string;

  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  readonly fileSize: number;
}
