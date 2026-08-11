import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);
  private readonly s3Client: S3Client;
  private readonly bucket: string;
  private readonly endpoint: string;

  constructor(private configService: ConfigService) {
    this.bucket = this.configService.get('BACKBLAZE_BUCKET_NAME');
    this.endpoint = this.configService.get('BACKBLAZE_ENDPOINT');

    this.s3Client = new S3Client({
      endpoint: this.endpoint,
      region: this.configService.get('BACKBLAZE_REGION'),
      credentials: {
        accessKeyId: this.configService.get('BACKBLAZE_KEY_ID'),
        secretAccessKey: this.configService.get('BACKBLAZE_APP_KEY'),
      },
      forcePathStyle: true,
    });

    this.logger.log('Backblaze S3 client initialized');
  }

  async uploadFile(
    file: Express.Multer.File,
    options?: {
      folder?: 'invoices' | 'transactions' | 'documents';
      customFilename?: string;
    },
  ): Promise<{ url: string; key: string; size: number }> {
    try {
      if (!file?.buffer || !Buffer.isBuffer(file.buffer)) {
        throw new BadRequestException('File buffer is invalid');
      }

      const fileExtension = file.originalname.split('.').pop() || 'bin';
      const uniqueFilename = options?.customFilename || `${uuidv4()}.${fileExtension}`;
      const folder = options?.folder || 'uploads';
      const key = `${folder}/${uniqueFilename}`;

      this.logger.log(`Uploading file to Backblaze: ${key}`);

      const upload = new Upload({
        client: this.s3Client,
        params: {
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
        },
      });

      await upload.done();

      const url = `${this.endpoint}/${this.bucket}/${key}`;

      this.logger.log(`File uploaded successfully: ${key}`);

      return { url, key, size: file.size };
    } catch (err: any) {
      this.logger.error('Backblaze upload failed', {
        message: err.message,
        code: err.Code,
        statusCode: err.$metadata?.httpStatusCode,
      });
      throw new InternalServerErrorException('File upload failed');
    }
  }

  async deleteFile(key: string): Promise<void> {
    try {
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      this.logger.log(`File deleted: ${key}`);
    } catch (err: any) {
      this.logger.error('Backblaze delete failed', err);
    }
  }
}