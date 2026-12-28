import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions, TypeOrmOptionsFactory } from '@nestjs/typeorm';

@Injectable()
export class TypeOrmConfigService implements TypeOrmOptionsFactory {
  constructor(private configService: ConfigService) {}
  createTypeOrmOptions(): TypeOrmModuleOptions {
    return {
      type: 'mysql',
      host: this.configService.get('DATABASE_HOST'),
      port: +this.configService.get('DATABASE_PORT'),
      username: this.configService.get('DATABASE_USERNAME'),
      password: this.configService.get('DATABASE_PASSWORD'),
      database: this.configService.get('DATABASE_NAME'),
      autoLoadEntities: true,
      // DATABASE_SYNCHRONIZE=false → ساخت جدول‌ها از گارد اسکیمای بوت.
      synchronize:
        this.configService.get('NODE_ENV') !== 'production' &&
        this.configService.get('DATABASE_SYNCHRONIZE') !== 'false',

      retryAttempts: 20,
      retryDelay: 3000,
    };
  }
}
