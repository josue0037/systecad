import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Role } from '@compuzells/db';
import { jwtSecret } from './secrets';

export interface JwtPayload {
  sub: string;
  email: string;
  rol: Role;
  iat?: number;
  exp?: number;
}

/** Usuario autenticado que se inyecta en `req.user`. */
export interface AuthUser {
  id: string;
  email: string;
  rol: Role;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtSecret(),
    });
  }

  validate(payload: JwtPayload): AuthUser {
    return { id: payload.sub, email: payload.email, rol: payload.rol };
  }
}