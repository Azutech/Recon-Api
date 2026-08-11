import {
  Controller,
  Get,
  Post,
  UseInterceptors,
  Req,
  Res,
  UploadedFile,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { UploadService } from './upload.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';

@Controller('uploads')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}


@Post('uploadFile')
@UseInterceptors(FileInterceptor('file'))
async uploadFile(
  @UploadedFile() file: Express.Multer.File,
  @Res() res: Response,
) {
  // Validate file exists and has buffer
  if (!file || !file.buffer || !Buffer.isBuffer(file.buffer)) {
    throw new BadRequestException('Invalid file or no buffer provided');
  }

  const result = await this.uploadService.uploadFile(file, {
    folder: 'invoices',
  });
  return res.status(HttpStatus.CREATED).json({
    success: true,
    data: result,
  });
}
}
