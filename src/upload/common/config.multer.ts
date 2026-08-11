// src/common/config/multer.config.ts
import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';

export const csvMulterConfig = {
  storage: memoryStorage(), // keep in memory, upload to Backblaze
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
  },
  fileFilter: (
    _req: any,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (!file.originalname.match(/\.(csv)$/i)) {
      return cb(new BadRequestException('Only CSV files are allowed'), false);
    }
    cb(null, true);
  },
};

export const documentMulterConfig = {
  storage: memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (
    _req: any,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (!file.originalname.match(/\.(pdf|png|jpg|jpeg)$/i)) {
      return cb(
        new BadRequestException('Only PDF, PNG, JPG files are allowed'),
        false,
      );
    }
    cb(null, true);
  },
};
