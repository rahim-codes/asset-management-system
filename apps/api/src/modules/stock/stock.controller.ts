import {
  stockMoveSchema,
  stockQuerySchema,
  type SessionUser,
  type StockMoveInput,
  type StockQuery,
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
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { MasterService } from '../master/master.service.js';
import { StockService } from './stock.service.js';

@ApiTags('Parts stock')
@Controller('parts-stock')
export class StockController {
  constructor(
    private readonly stock: StockService,
    private readonly master: MasterService,
  ) {}

  @RequirePermission('parts_stock.view')
  @Get()
  list(@CurrentUser() user: SessionUser, @Query(new ZodPipe(stockQuerySchema)) query: StockQuery) {
    return this.stock.list(user.company.id, query);
  }

  /** What a technician can choose in a service report. */
  @RequirePermission('service_reports.edit', 'parts_stock.view')
  @Get('options')
  options(@CurrentUser() user: SessionUser) {
    return this.stock.options(user.company.id);
  }

  @RequirePermission('parts_stock.view')
  @Get('moves')
  movesOfToday(@CurrentUser() user: SessionUser) {
    return this.stock.moves(user.company.id);
  }

  @RequirePermission('parts_stock.view')
  @Get('parts/:id/moves')
  movesOfPart(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.stock.moves(user.company.id, id);
  }

  @RequirePermission('parts_stock.add')
  @Post('moves')
  @HttpCode(204)
  @ApiZodBody(stockMoveSchema)
  record(@CurrentActor() actor: Actor, @Body(new ZodPipe(stockMoveSchema)) input: StockMoveInput) {
    return this.stock.record(actor, input);
  }

  /** The same list as in Setup, so the store can add a part without the Super Admin. */
  @RequirePermission('parts_stock.add')
  @Post('parts')
  @ApiBody({ description: 'See masterSchemas.parts.', schema: { type: 'object' } })
  addPart(@CurrentActor() actor: Actor, @Body() body: unknown) {
    return this.master.create(actor, 'parts', body);
  }

  @RequirePermission('parts_stock.edit')
  @Put('parts/:id')
  @ApiBody({ description: 'See masterSchemas.parts.', schema: { type: 'object' } })
  updatePart(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.master.update(actor, 'parts', id, body);
  }
}
