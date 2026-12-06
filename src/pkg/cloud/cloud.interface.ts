// contract for cloud storage service
import { GetObjectCommandOutput } from '@aws-sdk/client-s3';
// dependency injection
export interface ICloudProvider {
  // return Key/Id/url
  uploadFile(file: Express.Multer.File, path: string): Promise<string>;
  deleteFile(key: string): Promise<void>;
  getFile(key: string): Promise<GetObjectCommandOutput>;
  generatePresignedUrl(file: Partial<Express.Multer.File>, path: string): Promise<string>;
}