import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import {
  AllExceptionsFilter,
  CorrelationMiddleware,
  WinstonLogger,
} from '@aoap/aoap-data-layer';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/');

  // 1. Correlation ID + CLS
  app.use(new CorrelationMiddleware().use.bind(new CorrelationMiddleware()));

  // 2. Global exception filter (auto-injected logger)
  const logger = app.get(WinstonLogger);
  app.useGlobalFilters(new AllExceptionsFilter(logger));

  // ✅ Security middleware
  app.use(helmet());
  // ✅ Enable cookie parsing
  app.use(cookieParser());
  // Increase JSON payload limit
  app.use(json({ limit: '50mb' }));
  // Increase URL-encoded payload limit (important for form data)
  app.use(urlencoded({ limit: '50mb', extended: true }));

  app.enableCors({
    origin:
      process.env.ALLOWED_ORIGINS?.split(',').map((org) => org.trim()) || '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true, // allows cookies/auth headers if needed
  });

  // Swagger config
  const config = new DocumentBuilder()
    .setTitle('Booking API')
    .setDescription('API for booking catalogs')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter JWT access token',
      },
      'JWT-auth',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  // Swagger UI available at http://localhost:9191/api-docs
  SwaggerModule.setup('api/booking/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true, // ✅ keeps JWT token after page reload
    },
  });
  console.log(
    `[Catalog Service] running on http://localhost:${process.env.PORT}`,
  );
  // ✅ Validation (auto-validate DTOs, strips unknown fields)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  await app.listen(process.env.PORT || 9292);
}
bootstrap();
