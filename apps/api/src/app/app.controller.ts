import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { Public } from './auth/public.decorator.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  /** Health-check / welcome — publicly accessible, no JWT required. */
  @Public()
  @Get()
  getData() {
    return this.appService.getData();
  }
}
