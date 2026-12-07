import {
  Controller,
  Post,
  Get,
  UseInterceptors,
  UploadedFile,
  HttpStatus,
  Res,
  BadRequestException,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Response } from 'express';

import { UploadService } from './upload.service';

@Controller('uploads')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post('uploadFile')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 50 * 1024 * 1024, // 50MB
      },
    }),
  )
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Res() res: Response,
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    const result = await this.uploadService.uploadFile(file, {
      folder: 'documents',
    });

    return res.status(HttpStatus.CREATED).json({
      success: true,
      data: result,
    });
  }

  @Get('viewDocuments')
  async getDocuments(
    @Query('folder') folder?: 'invoices' | 'transactions' | 'documents',
  ) {
    const files = await this.uploadService.listFiles(folder);
    return {
      success: true,
      data: files,
    };
  }
}
