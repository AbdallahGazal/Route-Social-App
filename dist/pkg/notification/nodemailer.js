"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NodemailerProvider = void 0;
const nodemailer_1 = require("nodemailer");
class NodemailerProvider {
    client;
    fromEmail;
    constructor(config) {
        this.client = (0, nodemailer_1.createTransport)({
            host: config.host,
            port: config.port,
            secure: false,
            auth: {
                user: config.user,
                pass: config.pass,
            },
        });
        this.fromEmail = config.fromEmail;
    }
    async send(to, title, body) {
        await this.client.sendMail({
            from: this.fromEmail,
            to: to,
            subject: title,
            html: body,
        });
    }
}
exports.NodemailerProvider = NodemailerProvider;
