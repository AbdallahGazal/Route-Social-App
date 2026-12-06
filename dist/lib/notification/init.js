"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.firebaseProvider = exports.nodemailerProvider = exports.mailjetProvider = void 0;
const firebase_1 = require("../../pkg/notification/firebase");
const mailjet_1 = require("../../pkg/notification/mailjet");
const nodemailer_1 = require("../../pkg/notification/nodemailer");
const env_1 = require("../config/env");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = require("node:path");
// init mailjet
exports.mailjetProvider = new mailjet_1.MailjetProvider({
    apiKey: env_1.env.mailjet.apiKey,
    apiSecret: env_1.env.mailjet.apiSecret,
    fromEmail: env_1.env.mailjet.fromEmail,
    fromName: env_1.env.mailjet.fromName,
});
// init nodemailer
exports.nodemailerProvider = new nodemailer_1.NodemailerProvider({ user: env_1.env.nodemailer.user, host: 'smtp.gmail.com', port: 587, fromEmail: env_1.env.nodemailer.user, pass: env_1.env.nodemailer.password });
// init firebase
const firebaseConfig = JSON.parse(node_fs_1.default.readFileSync((0, node_path_1.resolve)(__dirname, '../config/route-social-app-c8682-firebase-adminsdk-fbsvc-2a43b18638.json'), "utf-8"));
exports.firebaseProvider = new firebase_1.FirebaseProvider(firebaseConfig);
