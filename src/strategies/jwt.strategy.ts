import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, ExtractJwt } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly configService: ConfigService) {
    const publicKeyPath =
      configService.get<string>('PUBLIC_KEY_PATH') ||
      path.join(process.cwd(), 'keys/public.pem');

    if (!fs.existsSync(publicKeyPath)) {
      throw new Error(`❌ Public key not found at ${publicKeyPath}`);
    }

    const publicKey = fs.readFileSync(publicKeyPath, 'utf8').trim();
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: publicKey, // <-- must be actual PEM string
      algorithms: ['RS256'],
    });
  }

  async validate(payload: any) {
    return {
      userId: payload.sub,
      email: payload.email,
      provider: payload.provider,
    };
  }
}
