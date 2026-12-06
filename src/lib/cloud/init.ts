import { env } from '../config/env';
import { S3CloudProvider } from './../../pkg/cloud/s3.cloud';
export const s3CloudProvider: S3CloudProvider = new S3CloudProvider({
  region: env.aws.s3.region,
  accessKey: env.aws.s3.accessKey,
  secretAccessKey: env.aws.s3.secretKey,
  bucketName: env.aws.s3.bucketName,
  endpointUrl: env.aws.s3.endpointUrl
}) 