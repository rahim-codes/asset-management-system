import {
  assignTicketSchema,
  boardQuerySchema,
  closedTicketsQuerySchema,
  decisionSchema,
  MAX_DOCUMENT_BYTES,
  newTicketSchema,
  optionalNoteSchema,
  serviceReportSchema,
  ticketNoteSchema,
  ticketPhotoTypeSchema,
  waitTicketSchema,
  type AssignTicketInput,
  type BoardQuery,
  type ClosedTicketsQuery,
  type DecisionInput,
  type EarlierSolution,
  type NewTicketInput,
  type OptionalNoteInput,
  type ServiceReportInput,
  type SessionUser,
  type TicketNoteInput,
  type TicketPhotoType,
  type WaitTicketInput,
} from '@ams/shared';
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
  Query,
  StreamableFile,
  UploadedFile,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { AcceptFile, type UploadedDocument } from '../storage/uploaded-file.js';
import { ServiceReportsService } from './service-reports.service.js';
import { SolutionsService } from './solutions.service.js';
import { TicketPhotosService } from './ticket-photos.service.js';
import { TicketWorkflowService } from './ticket-workflow.service.js';
import { TicketsService } from './tickets.service.js';

const Id = () => Param('id', ParseUUIDPipe);

/** The permission opens the route. TicketWorkflowService then checks this ticket and this user. */
@ApiTags('Tickets')
@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly workflow: TicketWorkflowService,
    private readonly reports: ServiceReportsService,
    private readonly photos: TicketPhotosService,
    private readonly solutions: SolutionsService,
  ) {}

  @RequirePermission('tickets.view')
  @Get('board')
  board(@CurrentUser() user: SessionUser, @Query(new ZodPipe(boardQuerySchema)) query: BoardQuery) {
    return this.tickets.board(user, query);
  }

  @RequirePermission('tickets.view')
  @Get('closed')
  closed(
    @CurrentUser() user: SessionUser,
    @Query(new ZodPipe(closedTicketsQuerySchema)) query: ClosedTicketsQuery,
  ) {
    return this.tickets.closed(user, query);
  }

  @RequirePermission('tickets.view', 'service_reports.view')
  @Get('technicians')
  technicians(@CurrentUser() user: SessionUser) {
    return this.tickets.technicians(user.company.id);
  }

  @RequirePermission('tickets.add')
  @Get('assets')
  searchAssets(@CurrentUser() user: SessionUser, @Query('search') search?: string) {
    return this.tickets.searchAssets(user, String(search ?? '').slice(0, 100));
  }

  @RequirePermission('tickets.add')
  @Get('assets/:code')
  findAsset(@CurrentUser() user: SessionUser, @Param('code') code: string) {
    return this.tickets.findAsset(user, code.toUpperCase());
  }

  @RequirePermission('tickets.view')
  @Get(':ticketNo')
  find(@CurrentUser() user: SessionUser, @Param('ticketNo') ticketNo: string) {
    return this.tickets.find(user, { ticketNo: ticketNo.toUpperCase() });
  }

  @RequirePermission('tickets.add')
  @Post()
  @ApiZodBody(newTicketSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(newTicketSchema)) input: NewTicketInput) {
    return this.tickets.create(actor, input);
  }

  @RequirePermission('tickets.edit')
  @Post(':id/assign')
  @HttpCode(204)
  @ApiZodBody(assignTicketSchema)
  assign(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Body(new ZodPipe(assignTicketSchema)) input: AssignTicketInput,
  ) {
    return this.workflow.assign(actor, id, input);
  }

  @RequirePermission('service_reports.edit')
  @Post(':id/start')
  @HttpCode(204)
  start(@CurrentActor() actor: Actor, @Id() id: string) {
    return this.workflow.start(actor, id);
  }

  @RequirePermission('service_reports.edit')
  @Put(':id/report')
  @HttpCode(204)
  @ApiZodBody(serviceReportSchema)
  saveReport(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Body(new ZodPipe(serviceReportSchema)) input: ServiceReportInput,
  ) {
    return this.reports.save(actor, id, input);
  }

  @RequirePermission('service_reports.edit')
  @Post(':id/ask-approval')
  @HttpCode(204)
  @ApiZodBody(optionalNoteSchema)
  askApproval(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Body(new ZodPipe(optionalNoteSchema)) { note }: OptionalNoteInput,
  ) {
    return this.workflow.askApproval(actor, id, note);
  }

  @RequirePermission('service_reports.approve')
  @Post(':id/decide')
  @HttpCode(204)
  @ApiZodBody(decisionSchema)
  decide(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Body(new ZodPipe(decisionSchema)) input: DecisionInput,
  ) {
    return this.workflow.decide(actor, id, input);
  }

  @RequirePermission('service_reports.edit')
  @Post(':id/wait')
  @HttpCode(204)
  @ApiZodBody(waitTicketSchema)
  wait(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Body(new ZodPipe(waitTicketSchema)) input: WaitTicketInput,
  ) {
    return this.workflow.wait(actor, id, input);
  }

  @RequirePermission('service_reports.edit')
  @Post(':id/resume')
  @HttpCode(204)
  resume(@CurrentActor() actor: Actor, @Id() id: string) {
    return this.workflow.resume(actor, id);
  }

  @RequirePermission('service_reports.edit')
  @Post(':id/resolve')
  @HttpCode(204)
  resolve(@CurrentActor() actor: Actor, @Id() id: string) {
    return this.workflow.resolve(actor, id);
  }

  @RequirePermission('tickets.add', 'tickets.edit')
  @Post(':id/confirm')
  @HttpCode(204)
  confirm(@CurrentActor() actor: Actor, @Id() id: string) {
    return this.workflow.confirm(actor, id);
  }

  @RequirePermission('tickets.add', 'tickets.edit')
  @Post(':id/reopen')
  @HttpCode(204)
  @ApiZodBody(ticketNoteSchema)
  reopen(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Body(new ZodPipe(ticketNoteSchema)) { note }: TicketNoteInput,
  ) {
    return this.workflow.reopen(actor, id, note);
  }

  @RequirePermission('tickets.add', 'tickets.edit')
  @Post(':id/cancel')
  @HttpCode(204)
  @ApiZodBody(ticketNoteSchema)
  cancel(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Body(new ZodPipe(ticketNoteSchema)) { note }: TicketNoteInput,
  ) {
    return this.workflow.cancel(actor, id, note);
  }

  @RequirePermission('tickets.add', 'service_reports.edit')
  @Post(':id/photos')
  @ApiConsumes('multipart/form-data')
  @AcceptFile(MAX_DOCUMENT_BYTES)
  addPhoto(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Body(new ZodPipe(ticketPhotoTypeSchema)) { type }: { type: TicketPhotoType },
    @UploadedFile() file: UploadedDocument | undefined,
  ) {
    return this.photos.add(actor, id, type, file);
  }

  /** For who repairs. Others have no use for it. */
  @RequirePermission('service_reports.edit')
  @Get(':id/solutions')
  findSolutions(@CurrentUser() user: SessionUser, @Id() id: string): Promise<EarlierSolution[]> {
    return this.solutions.find(user, id);
  }

  @RequirePermission('tickets.view')
  @Get(':id/photos/:photoId')
  async openPhoto(
    @CurrentUser() user: SessionUser,
    @Id() id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ) {
    const { photo, content } = await this.photos.open(user, id, photoId);
    return new StreamableFile(content, {
      type: photo.mimeType,
      length: photo.sizeBytes,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(photo.fileName)}`,
    });
  }

  @RequirePermission('service_reports.edit')
  @Delete(':id/photos/:photoId')
  @HttpCode(204)
  removePhoto(
    @CurrentActor() actor: Actor,
    @Id() id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ) {
    return this.photos.remove(actor, id, photoId);
  }
}
