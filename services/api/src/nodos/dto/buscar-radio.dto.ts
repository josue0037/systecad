import { Type } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';

export class BuscarRadioDto {
  /** Latitud del punto central (coordenada Y). */
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(-90)
  @Max(90)
  lat: number;

  /** Longitud del punto central (coordenada X). */
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(-180)
  @Max(180)
  lng: number;

  /** Radio de búsqueda en metros. */
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(50000)
  radioM: number;
}