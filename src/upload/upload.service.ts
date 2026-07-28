import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);
  private readonly s3Client: S3Client;
  private readonly bucket: string;

  constructor(private configService: ConfigService) {
    this.bucket = this.configService.get('B2_BUCKET_NAME');

    this.s3Client = new S3Client({
      endpoint: this.configService.get('B2_ENDPOINT'),
      region: this.configService.get('B2_REGION'),
      credentials: {
        accessKeyId: this.configService.get('B2_KEY_ID'),
        secretAccessKey: this.configService.get('B2_APPLICATION_KEY'),
      },
      forcePathStyle: true,
    });
    console.log(this.s3Client.config.credentials);
  }

  findAll() {
    return `This action returns all upload`;
  }

  findOne(id: number) {
    return `This action returns a #${id} upload`;
  }

  remove(id: number) {
    return `This action removes a #${id} upload`;
  }
}
