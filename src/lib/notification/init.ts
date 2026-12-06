import { FirebaseProvider } from "../../pkg/notification/firebase";
import {MailjetProvider} from "../../pkg/notification/mailjet";
import { NodemailerProvider } from "../../pkg/notification/nodemailer";
import {env} from "../config/env";
import fs from "node:fs";
import {resolve} from "node:path";

// init mailjet
export const mailjetProvider = new MailjetProvider({
    apiKey: env.mailjet.apiKey,
    apiSecret: env.mailjet.apiSecret,
    fromEmail: env.mailjet.fromEmail,
    fromName: env.mailjet.fromName,
});

// init nodemailer
export const nodemailerProvider = new NodemailerProvider({user: env.nodemailer.user, host:'smtp.gmail.com', port: 587, fromEmail: env.nodemailer.user, pass: env.nodemailer.password});

// init firebase
const firebaseConfig = JSON.parse(fs.readFileSync(resolve(__dirname, '../config/route-social-app-c8682-firebase-adminsdk-fbsvc-2a43b18638.json'), "utf-8"));

export const firebaseProvider: FirebaseProvider = new FirebaseProvider(firebaseConfig)