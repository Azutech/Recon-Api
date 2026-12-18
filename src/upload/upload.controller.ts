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
import { THROTTLE } from '../guards/throttle/limits';

@Controller('uploads')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @THROTTLE.upload
  @Post('uploadFile')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      // Matches recon-web's verify step (10 MB). Enforced here, while the file streams in;
      // the file type is checked in UploadService. nginx's client_max_body_size must stay above this.
      limits: {
        fileSize: 10 * 1024 * 1024,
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
