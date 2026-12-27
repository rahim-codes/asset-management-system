import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { env, isProduction } from './config/env.js';

const app = configureApp(await NestFactory.create<NestExpressApplication>(AppModule));

if (!isProduction) {
  const config = new DocumentBuilder().setTitle('Asset Management API').setVersion('0.1').build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config));
}

const server = await app.listen(env.PORT);
// Next.js and Nginx use a connection again. It must not close while they are about to send.
server.keepAliveTimeout = 75_000;
server.headersTimeout = 80_000;
new Logger('Main').log(`API is running at http://localhost:${env.PORT}/api`);
