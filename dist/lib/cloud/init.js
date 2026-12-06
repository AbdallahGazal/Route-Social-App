"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.s3CloudProvider = void 0;
const env_1 = require("../config/env");
const s3_cloud_1 = require("./../../pkg/cloud/s3.cloud");
exports.s3CloudProvider = new s3_cloud_1.S3CloudProvider({
    region: env_1.env.aws.s3.region,
    accessKey: env_1.env.aws.s3.accessKey,
    secretAccessKey: env_1.env.aws.s3.secretKey,
    bucketName: env_1.env.aws.s3.bucketName,
    endpointUrl: env_1.env.aws.s3.endpointUrl
});
