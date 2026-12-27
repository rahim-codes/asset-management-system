import {
  assetQuerySchema,
  assetSchema,
  documentTypeSchema,
  MAX_DOCUMENT_BYTES,
  MAX_IMPORT_BYTES,
  stickerPrintSchema,
  type AssetDocumentType,
  type AssetInput,
  type AssetQuery,
  type SessionUser,
  type StickerPrint,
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
import { AppException } from '../../common/app-exception.js';
import { XLSX_TYPE } from '../../common/excel.js';
import { ApiZodBody, ZodPipe } from '../../common/zod.js';
import type { Actor } from '../audit/audit.service.js';
import { CurrentActor, CurrentUser, RequirePermission } from '../auth/access.decorators.js';
import { AcceptFile, type UploadedDocument } from '../storage/uploaded-file.js';
import { AssetDocumentsService } from './asset-documents.service.js';
import { AssetImportService } from './asset-import.service.js';
import { AssetsService } from './assets.service.js';

@ApiTags('Assets')
@Controller('assets')
export class AssetsController {
  constructor(
    private readonly assets: AssetsService,
    private readonly documents: AssetDocumentsService,
    private readonly imports: AssetImportService,
  ) {}

  @RequirePermission('assets.view', 'stickers.view')
  @Get()
  list(@CurrentUser() user: SessionUser, @Query(new ZodPipe(assetQuerySchema)) query: AssetQuery) {
    return this.assets.list(user, query);
  }

  @RequirePermission('assets.add')
  @Get('next-code')
  nextCode(
    @CurrentUser() user: SessionUser,
    @Query('categoryId', ParseUUIDPipe) categoryId: string,
  ) {
    return this.assets.previewCode(user.company.id, categoryId);
  }

  @RequirePermission('assets.add')
  @Get('import/template')
  async importTemplate(@CurrentUser() user: SessionUser) {
    return new StreamableFile(await this.imports.template(user.company.id), {
      type: XLSX_TYPE,
      disposition: 'attachment; filename="asset-import.xlsx"',
    });
  }

  /** Without ?save=true the file is only checked. */
  @RequirePermission('assets.add')
  @Post('import')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @AcceptFile(MAX_IMPORT_BYTES)
  import(
    @CurrentActor() actor: Actor,
    @UploadedFile() file: UploadedDocument | undefined,
    @Query('save') save?: string,
  ) {
    if (!file) throw new AppException('WRONG_EXCEL_FILE');
    return this.imports.run(actor, file.buffer, save !== 'true');
  }

  @RequirePermission('stickers.print')
  @Post('stickers/printed')
  @HttpCode(204)
  @ApiZodBody(stickerPrintSchema)
  stickersPrinted(
    @CurrentActor() actor: Actor,
    @Body(new ZodPipe(stickerPrintSchema)) print: StickerPrint,
  ) {
    return this.assets.recordStickerPrint(actor, print);
  }

  @RequirePermission('assets.view')
  @Get(':code')
  find(@CurrentUser() user: SessionUser, @Param('code') code: string) {
    return this.assets.find(user, code.toUpperCase());
  }

  @RequirePermission('assets.add')
  @Post()
  @ApiZodBody(assetSchema)
  create(@CurrentActor() actor: Actor, @Body(new ZodPipe(assetSchema)) input: AssetInput) {
    return this.assets.create(actor, input);
  }

  @RequirePermission('assets.edit')
  @Put(':id')
  @ApiZodBody(assetSchema)
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(assetSchema)) input: AssetInput,
  ) {
    return this.assets.update(actor, id, input);
  }

  /** Who adds an asset may also add its photo and invoice. */
  @RequirePermission('assets.add', 'assets.edit')
  @Post(':id/documents')
  @ApiConsumes('multipart/form-data')
  @AcceptFile(MAX_DOCUMENT_BYTES)
  addDocument(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(documentTypeSchema)) { type }: { type: AssetDocumentType },
    @UploadedFile() file: UploadedDocument | undefined,
  ) {
    return this.documents.add(actor, id, type, file);
  }

  @RequirePermission('assets.view')
  @Get(':id/documents/:documentId')
  async openDocument(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    const { document, content } = await this.documents.open(user, id, documentId);
    const place = document.mimeType.startsWith('image/') ? 'inline' : 'attachment';
    return new StreamableFile(content, {
      type: document.mimeType,
      length: document.sizeBytes,
      disposition: `${place}; filename*=UTF-8''${encodeURIComponent(document.fileName)}`,
    });
  }

  @RequirePermission('assets.edit')
  @Delete(':id/documents/:documentId')
  @HttpCode(204)
  removeDocument(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return this.documents.remove(actor, id, documentId);
  }
}
