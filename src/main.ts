import { AppModule } from '@/app.module';
import { NestFactory } from '@nestjs/core';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('booking');

  await app.listen(process.env.PORT ?? 9292);

  console.log(
    `[Catalog Booking Service] running on http://localhost:${process.env.PORT}`,
  );
}
bootstrap();
