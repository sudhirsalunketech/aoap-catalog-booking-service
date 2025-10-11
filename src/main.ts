import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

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
  SwaggerModule.setup('api/booking/docs', app, document);

  await app.listen(process.env.PORT ?? 9292);

  // ✅ Enable CORS for your frontend
  app.enableCors({
    origin: ['http://localhost:3000', 'http://localhost:9191'],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true, // allows cookies/auth headers if needed
  });

  // ✅ Validation (auto-validate DTOs, strips unknown fields)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true, // throw error if unknown field present
      transform: true,
    }),
  );

  // ✅ Swagger Config
  const config = new DocumentBuilder()
    .setTitle('Product Catalog API')
    .setDescription('API documentation for product catalog management')
    .setVersion('1.0')
    .addBearerAuth() // optional: adds JWT auth header in Swagger UI
    .build();

  const document = SwaggerModule.createDocument(app, config);

  // Swagger UI available at http://localhost:9191/api-docs
  SwaggerModule.setup('api/api-docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true, // ✅ keeps JWT token after page reload
    },
  });

  await app.listen(process.env.PORT || 9191);
}
bootstrap();
