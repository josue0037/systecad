import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ModeloGeneralDto {
  @IsString() @MinLength(1) @MaxLength(180) name: string;
  @IsString() @MinLength(1) @MaxLength(200) classificationId: string;
  @IsString() @MinLength(1) @MaxLength(200) typeId: string;
  @IsOptional() @IsString() @MaxLength(120) brand?: string;
  @IsOptional() @IsString() @MaxLength(120) model?: string;
  @IsOptional() @IsString() @MaxLength(500) ports?: string;
  @IsOptional() @IsString() @MaxLength(120) voltage?: string;
  @IsOptional() @IsString() @MaxLength(40) icon?: string;
  @IsOptional() @IsString() @MaxLength(2048) manualUrl?: string;
  @IsOptional() @IsString() @MaxLength(750000) photo?: string;
}
export class EntradaGeneralDto {
  @IsString() @MinLength(1) @MaxLength(120) label: string;
  @IsOptional() @IsString() @MaxLength(200) parentId?: string;
  @IsOptional() @IsString() @MaxLength(40) icon?: string;
}
