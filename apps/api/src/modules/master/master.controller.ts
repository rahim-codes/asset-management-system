import {
  listQuerySchema,
  MASTER_RESOURCES,
  type ListQuery,
  type MasterResource,
  type SessionUser,
} from '@ams/shared';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  type PipeTransform,
} from '@nestjs/common';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { AppException } from '../../common/app-exception.js';
import { ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, OnlyRole, SignedIn } from '../auth/access.decorators.js';
import { MasterService } from './master.service.js';

class ResourcePipe implements PipeTransform<string, MasterResource> {
  transform(value: string): MasterResource {
    const resource = MASTER_RESOURCES.find((name) => name === value);
    if (!resource) throw new AppException('NOT_FOUND');
    return resource;
  }
}

/** Setup lists. Records are switched off instead of deleted, because old assets still use them. */
@ApiTags('Setup')
@ApiParam({ name: 'resource', enum: MASTER_RESOURCES })
@Controller('master/:resource')
export class MasterController {
  constructor(private readonly master: MasterService) {}

  /** Names for select boxes. Every signed-in user needs them in forms. */
  @SignedIn()
  @Get('options')
  options(
    @CurrentUser() user: SessionUser,
    @Param('resource', ResourcePipe) resource: MasterResource,
  ) {
    return this.master.options(user.company.id, resource);
  }

  @OnlyRole('SUPER_ADMIN')
  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Param('resource', ResourcePipe) resource: MasterResource,
    @Query(new ZodPipe(listQuerySchema)) query: ListQuery,
  ) {
    return this.master.list(user.company.id, resource, query);
  }

  @OnlyRole('SUPER_ADMIN')
  @Post()
  @ApiBody({ description: 'See masterSchemas in packages/shared.', schema: { type: 'object' } })
  create(
    @CurrentActor() actor: Actor,
    @Param('resource', ResourcePipe) resource: MasterResource,
    @Body() body: unknown,
  ) {
    return this.master.create(actor, resource, body);
  }

  @OnlyRole('SUPER_ADMIN')
  @Put(':id')
  @ApiBody({ description: 'See masterSchemas in packages/shared.', schema: { type: 'object' } })
  update(
    @CurrentActor() actor: Actor,
    @Param('resource', ResourcePipe) resource: MasterResource,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.master.update(actor, resource, id, body);
  }
}
