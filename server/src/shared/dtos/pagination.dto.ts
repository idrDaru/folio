import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class PaginationDto {
  @IsOptional()
  @Transform(({ value }) => {
    const num = Number(value);
    return isNaN(num) ? 1 : num;
  })
  @IsInt()
  @Min(1)
  readonly page: number;

  @IsOptional()
  @Transform(({ value }) => {
    const num = Number(value);
    return isNaN(num) ? 10 : num;
  })
  @IsInt()
  @Min(1)
  @Max(100)
  readonly take: number;

  @IsOptional()
  @IsString()
  readonly search?: string;
}
