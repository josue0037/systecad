import { IsObject, IsOptional } from 'class-validator';

export class GuardarTopologiaDto {
  @IsObject() diagram: Record<string, unknown>;
  @IsObject() buildings: Record<string, Record<string, unknown>>;
  @IsObject() containers: Record<string, Record<string, unknown>>;
  @IsObject() deviceModels: Record<string, Record<string, unknown>>;
  @IsObject() devices: Record<string, Record<string, unknown>>;
  @IsObject() connections: Record<string, Record<string, unknown>>;
  @IsObject() catalogs: Record<string, unknown>;
  @IsOptional() @IsObject() removed?: Record<string, string[]>;
}
