import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator';
import { BetaService } from './beta.service';
import { ClaveBetaGuard } from './clave-beta.guard';
import { FeedbackBetaDto, MarcarDto, ValidacionBetaDto } from './beta.dto';

/**
 * Lo que antes guardaba la hoja de Google para la beta web. No usa el JWT del
 * admin: lo protege la clave compartida (ClaveBetaGuard). Todas las peticiones
 * llegan desde Cloudflare, así que el límite por IP no aplica aquí; el límite
 * por correo y por día está en BetaService.
 */
@Public()
@SkipThrottle()
@UseGuards(ClaveBetaGuard)
@Controller('beta')
export class BetaController {
  constructor(private readonly beta: BetaService) {}

  @Get('salud')
  salud() {
    return { ok: true };
  }

  @Post('feedback')
  @HttpCode(200)
  feedback(@Body() d: FeedbackBetaDto) {
    return this.beta.feedback(d);
  }

  @Post('validaciones')
  @HttpCode(200)
  validacion(@Body() d: ValidacionBetaDto) {
    return this.beta.validacion(d);
  }

  @Get('validaciones/abiertas')
  abiertas() {
    return this.beta.abiertas();
  }

  @Get('validaciones/pendientes')
  pendientes() {
    return this.beta.pendientes();
  }

  @Post('validaciones/marcar')
  @HttpCode(200)
  marcar(@Body() d: MarcarDto) {
    return this.beta.marcar(d.filas, d.pr);
  }
}
