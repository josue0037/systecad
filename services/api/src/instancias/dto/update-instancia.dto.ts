import { PartialType } from '@nestjs/mapped-types';
import { CreateInstanciaDto } from './create-instancia.dto';

export class UpdateInstanciaDto extends PartialType(CreateInstanciaDto) {}