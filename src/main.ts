import { AppModule } from '@/app.module';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/booking');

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

  console.log(
    `[Booking Service] running on http://localhost:${process.env.PORT}`,
  );
}
bootstrap();
