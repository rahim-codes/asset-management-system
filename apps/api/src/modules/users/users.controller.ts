import {
  userQuerySchema,
  userSchema,
  type SessionUser,
  type UserInput,
  type UserQuery,
} from '@ams/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { UsersService } from './users.service.js';

@ApiTags('Users and roles')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @RequirePermission('users.view')
  @Get()
  list(@CurrentUser() user: SessionUser, @Query(new ZodPipe(userQuerySchema)) query: UserQuery) {
    return this.users.list(user.company.id, query);
  }

  @RequirePermission('users.add')
  @Post()
  @ApiZodBody(userSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(userSchema)) input: UserInput) {
    return this.users.create(actor, input);
  }

  @RequirePermission('users.edit')
  @Put(':id')
  @ApiZodBody(userSchema)
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(userSchema)) input: UserInput,
  ) {
    return this.users.update(actor, id, input);
  }

  @RequirePermission('users.edit')
  @Post(':id/reset-password')
  @HttpCode(200)
  resetPassword(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.resetPassword(actor, id);
  }

  @RequirePermission('users.edit')
  @Post(':id/reset-two-factor')
  @HttpCode(204)
  resetTwoFactor(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.resetTwoFactor(actor, id);
  }
}
