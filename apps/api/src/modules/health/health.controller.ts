import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DatabaseService } from '../../database/database.service.js';
import { Public } from '../auth/access.decorators.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Public()
  @Get()
  async check() {
    if (!(await this.db.isReachable())) throw new ServiceUnavailableException();
    return { status: 'ok' };
  }
}
