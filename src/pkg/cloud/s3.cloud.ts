import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  GetObjectCommandOutput,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { ICloudProvider } from "./cloud.interface";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { toSeconds } from "../utils/time";

interface IS3Config {
  region: string;
  accessKey: string;
  secretAccessKey: string;
  bucketName: string;
  endpointUrl: string;
}

export class S3CloudProvider implements ICloudProvider {
  private readonly client: S3Client;
  private readonly bucketName: string;
  constructor(config: IS3Config) {
    this.client = new S3Client({
      region: config.region,
      forcePathStyle: true,
      endpoint: config.endpointUrl,
      credentials: {
        accessKeyId: config.accessKey || "test",
        secretAccessKey: config.secretAccessKey || "test",
      },
    });
    this.bucketName = config.bucketName;
  }
  // path: "posts"
  async uploadFile(file: Express.Multer.File, path: string): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Body: file.buffer,
      ContentType: file.mimetype,
      Key: `${path}/${new Date().toISOString()}-${file.originalname}`,
    });
    await this.client.send(command);
    return command.input.Key as string;
  }
  async deleteFile(key: string): Promise<void> {
    const command = new DeleteObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });
    await this.client.send(command);
  }
  async deleteFiles(keys: string[]): Promise<void> {
    const deleteParams = {
      Bucket: this.bucketName,
      Delete: {
        Objects: keys.map((key) => ({ Key: key })),
      },
    };
    await this.client.send(new DeleteObjectsCommand(deleteParams));
  }
  async getFile(key: string): Promise<GetObjectCommandOutput> {
    return await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );
  }
  async generatePresignedUrl(
    file: Partial<Express.Multer.File>,
    path: string,
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: `${path}/${new Date().toISOString()}-${file.originalname}`,
      ContentType: file.mimetype,
    });
    return await getSignedUrl(this.client, command, {
      expiresIn: toSeconds(5, "minutes"),
    });
  }
}
