import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { AssetDocumentsService } from './asset-documents.service.js';
import { AssetImportService } from './asset-import.service.js';
import { AssetsController } from './assets.controller.js';
import { AssetsService } from './assets.service.js';

@Module({
  imports: [StorageModule],
  controllers: [AssetsController],
  providers: [AssetsService, AssetDocumentsService, AssetImportService],
  exports: [AssetsService],
})
export class AssetsModule {}
