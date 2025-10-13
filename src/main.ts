import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/booking');

  // ✅ Security middleware
  app.use(helmet());
  // Increase JSON payload limit
  app.use(json({ limit: '50mb' }));
  // Increase URL-encoded payload limit (important for form data)
  app.use(urlencoded({ limit: '50mb', extended: true }));

  app.enableCors({
    origin: [
      'http://localhost:5173',
      'http://localhost:5000',
      'http://localhost:9090',
    ],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true, // allows cookies/auth headers if needed
  });

  // Swagger config
  const config = new DocumentBuilder()
    .setTitle('Booking API')
    .setDescription('API for booking catalogs')
    .setVersion('1.0')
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
      forbidNonWhitelisted: true, // throw error if unknown field present
      transform: true,
    }),
  );

  await app.listen(process.env.PORT || 9292);
}
bootstrap();
