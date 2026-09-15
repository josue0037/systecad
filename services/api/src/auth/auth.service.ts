import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { JwtPayload } from './jwt.strategy';
import { jwtSecret, refreshSecret } from './secrets';

const ACCESS_TTL = '15m';
const REFRESH_TTL = '7d';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { email, deleted_at: null },
      include: { rol: true },
    });
    if (!usuario || usuario.estado !== 'ACTIVO') {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordOk = await bcrypt.compare(password, usuario.passwordHash);
    if (!passwordOk) throw new UnauthorizedException('Credenciales inválidas');

    return this.issueTokens(usuario.id, usuario.email, usuario.rol.nombre);
  }

  async refresh(refreshToken: string) {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(refreshToken, {
        secret: refreshSecret(),
      });
    } catch {
      throw new UnauthorizedException('Refresh token inválido');
    }

    const usuario = await this.prisma.usuario.findUnique({
      where: { id: payload.sub, deleted_at: null },
      include: { rol: true },
    });
    if (!usuario || usuario.estado !== 'ACTIVO') {
      throw new UnauthorizedException('Refresh token inválido');
    }

    return this.issueTokens(usuario.id, usuario.email, usuario.rol.nombre);
  }

  private async issueTokens(
    id: string,
    email: string,
    rol: string,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    user: { id: string; email: string; rol: string };
  }> {
    const accessToken = await this.jwt.signAsync(
      { email, rol },
      {
        secret: jwtSecret(),
        expiresIn: ACCESS_TTL,
        subject: id,
      },
    );

    const refreshToken = await this.jwt.signAsync(
      {},
      {
        secret: refreshSecret(),
        expiresIn: REFRESH_TTL,
        subject: id,
      },
    );

    return { accessToken, refreshToken, user: { id, email, rol } };
  }
}