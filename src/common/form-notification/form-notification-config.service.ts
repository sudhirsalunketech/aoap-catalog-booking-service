import {
  FormNotificationForm,
  resolveFormAdminEmail,
  resolveFormNotificationBcc,
} from '@/config/form-notification-config';
import { SystemConfigRepo } from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class FormNotificationConfigService {
  constructor(
    private readonly systemConfigRepo: SystemConfigRepo,
    private readonly configService: ConfigService,
  ) {}

  getAdminEmail(form: FormNotificationForm): Promise<string> {
    return resolveFormAdminEmail(this.systemConfigRepo, form, (key) =>
      this.configService.get<string>(key),
    );
  }

  getBcc(): Promise<string[] | undefined> {
    return resolveFormNotificationBcc(this.systemConfigRepo, (key) =>
      this.configService.get<string>(key),
    );
  }
}
