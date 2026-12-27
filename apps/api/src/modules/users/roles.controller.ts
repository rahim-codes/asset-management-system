import { roleSchema, type RoleInput, type SessionUser } from '@ams/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import {
  CurrentActor,
  CurrentUser,
  OnlyRole,
  RequirePermission,
} from '../auth/access.decorators.js';
import { RolesService } from './roles.service.js';

@ApiTags('Users and roles')
@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @RequirePermission('users.view')
  @Get()
  list(@CurrentUser() user: SessionUser) {
    return this.roles.list(user.company.id);
  }

  @OnlyRole('SUPER_ADMIN')
  @Post()
  @ApiZodBody(roleSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(roleSchema)) input: RoleInput) {
    return this.roles.create(actor, input);
  }

  @OnlyRole('SUPER_ADMIN')
  @Put(':id')
  @ApiZodBody(roleSchema)
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(roleSchema)) input: RoleInput,
  ) {
    return this.roles.update(actor, id, input);
  }

  @OnlyRole('SUPER_ADMIN')
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.roles.remove(actor, id);
  }
}
