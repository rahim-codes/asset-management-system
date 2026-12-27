import {
  budgetsSchema,
  budgetYearSchema,
  type BudgetsInput,
  type BudgetYear,
  type SessionUser,
} from '@ams/shared';
import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, OnlyRole } from '../auth/access.decorators.js';
import { BudgetsService } from './budgets.service.js';

@ApiTags('Setup')
@OnlyRole('SUPER_ADMIN')
@Controller('budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  findCurrent(@CurrentUser() user: SessionUser): Promise<BudgetYear> {
    return this.budgets.find(user.company.id);
  }

  @Get(':year')
  find(
    @CurrentUser() user: SessionUser,
    @Param('year', new ZodPipe(budgetYearSchema)) year: number,
  ): Promise<BudgetYear> {
    return this.budgets.find(user.company.id, year);
  }

  @Put(':year')
  @ApiZodBody(budgetsSchema)
  save(
    @CurrentActor() actor: Actor,
    @Param('year', new ZodPipe(budgetYearSchema)) year: number,
    @Body(new ZodPipe(budgetsSchema)) input: BudgetsInput,
  ): Promise<BudgetYear> {
    return this.budgets.save(actor, year, input);
  }
}
