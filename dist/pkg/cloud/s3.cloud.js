"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.S3CloudProvider = void 0;
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const time_1 = require("../utils/time");
class S3CloudProvider {
    client;
    bucketName;
    constructor(config) {
        this.client = new client_s3_1.S3Client({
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
    async uploadFile(file, path) {
        const command = new client_s3_1.PutObjectCommand({
            Bucket: this.bucketName,
            Body: file.buffer,
            ContentType: file.mimetype,
            Key: `${path}/${new Date().toISOString()}-${file.originalname}`,
        });
        await this.client.send(command);
        return command.input.Key;
    }
    async deleteFile(key) {
        const command = new client_s3_1.DeleteObjectCommand({
            Bucket: this.bucketName,
            Key: key,
        });
        await this.client.send(command);
    }
    async deleteFiles(keys) {
        const deleteParams = {
            Bucket: this.bucketName,
            Delete: {
                Objects: keys.map((key) => ({ Key: key })),
            },
        };
        await this.client.send(new client_s3_1.DeleteObjectsCommand(deleteParams));
    }
    async getFile(key) {
        return await this.client.send(new client_s3_1.GetObjectCommand({
            Bucket: this.bucketName,
            Key: key,
        }));
    }
    async generatePresignedUrl(file, path) {
        const command = new client_s3_1.PutObjectCommand({
            Bucket: this.bucketName,
            Key: `${path}/${new Date().toISOString()}-${file.originalname}`,
            ContentType: file.mimetype,
        });
        return await (0, s3_request_presigner_1.getSignedUrl)(this.client, command, {
            expiresIn: (0, time_1.toSeconds)(5, "minutes"),
        });
    }
}
exports.S3CloudProvider = S3CloudProvider;
