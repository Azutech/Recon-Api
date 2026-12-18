import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { v4 as uuidv4 } from 'uuid';
import { Readable } from 'stream';

type UploadFolder = 'invoices' | 'transactions' | 'documents';

// File types each folder accepts. Folders not listed (CSV imports) are checked by their own multer config.
const ALLOWED_TYPES: Partial<Record<UploadFolder, string[]>> = {
  documents: ['application/pdf', 'image/jpeg', 'image/png'],
};

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);
  private readonly s3Client: S3Client;
  private readonly bucket: string;
  private readonly endpoint: string;

  constructor(private configService: ConfigService) {
    this.bucket = this.configService.get('B2_BUCKET_NAME');
    this.endpoint = this.configService.get('B2_ENDPOINT');

    this.s3Client = new S3Client({
      endpoint: this.endpoint,
      region: this.configService.get('B2_REGION'),
      credentials: {
        accessKeyId: this.configService.get('B2_KEY_ID'),
        secretAccessKey: this.configService.get('B2_APPLICATION_KEY'),
      },
      forcePathStyle: true,
    });

    this.logger.log('Backblaze S3 client initialized');
  }

  // import { Readable } from 'stream';

  async listFiles(folder?: UploadFolder) {
    try {
      const files: Array<{
        key: string;
        url: string;
        size: number;
        lastModified: Date | null;
      }> = [];
      let continuationToken: string | undefined;

      do {
        const response = await this.s3Client.send(
          new ListObjectsV2Command({
            Bucket: this.bucket,
            Prefix: folder ? `${folder}/` : undefined,
            ContinuationToken: continuationToken,
          }),
        );

        for (const item of response.Contents || []) {
          if (!item.Key) continue;
          files.push({
            key: item.Key,
            url: `${this.endpoint}/${this.bucket}/${item.Key}`,
            size: item.Size || 0,
            lastModified: item.LastModified ?? null,
          });
        }

        continuationToken = response.IsTruncated
          ? response.NextContinuationToken
          : undefined;
      } while (continuationToken);

      return files;
    } catch (error: any) {
      this.logger.error('Backblaze list files failed', {
        message: error.message,
        code: error.Code,
        name: error.name,
      });
      throw new InternalServerErrorException('Failed to list files');
    }
  }

  async uploadFile(
    file: Express.Multer.File,
    options?: {
      folder?: UploadFolder;
      customFilename?: string;
    },
  ): Promise<{
    url: string;
    key: string;
    size: number;
  }> {
    try {
      if (!file?.buffer) {
        throw new BadRequestException('No file provided');
      }

      if (!Buffer.isBuffer(file.buffer)) {
        throw new BadRequestException('File buffer is invalid');
      }

      if (file.buffer.length === 0) {
        throw new BadRequestException('File is empty');
      }

      const folder = options?.folder || 'documents';
      const allowed = ALLOWED_TYPES[folder];
      if (allowed && !allowed.includes(file.mimetype)) {
        throw new BadRequestException('Upload a PDF, JPG or PNG.');
      }

      const extension =
        file.originalname.split('.').pop()?.toLowerCase() || 'bin';
      const filename = options?.customFilename || `${uuidv4()}.${extension}`;
      const key = `${folder}/${filename}`;

      this.logger.log(`Uploading file: ${key} (${file.buffer.length} bytes)`);

      // Wrap buffer in readable stream
      const stream = Readable.from(file.buffer);

      const upload = new Upload({
        client: this.s3Client,
        params: {
          Bucket: this.bucket,
          Key: key,
          Body: stream, // ← use stream instead of buffer
          ContentType: file.mimetype || 'application/octet-stream',
        },
      });

      await upload.done();

      const url = `${this.endpoint}/${this.bucket}/${key}`;

      this.logger.log(`File uploaded successfully: ${key}`);

      return {
        url,
        key,
        size: file.buffer.length,
      };
    } catch (error: any) {
      this.logger.error('Backblaze upload failed', {
        message: error.message,
        code: error.Code,
        name: error.name,
      });

      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new InternalServerErrorException('File upload failed');
    }
  }
}
