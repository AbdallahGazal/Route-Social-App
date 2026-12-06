"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MailjetProvider = void 0;
const node_mailjet_1 = __importDefault(require("node-mailjet"));
class MailjetProvider {
    client;
    fromEmail;
    fromName;
    constructor(config) {
        this.client = new node_mailjet_1.default({
            apiSecret: config.apiSecret,
            apiKey: config.apiKey,
        });
        this.fromName = config.fromName;
        this.fromEmail = config.fromEmail;
    }
    async send(to, title, body) {
        await this.client.post("send", { version: "v3.1" }).request({
            Messages: [
                {
                    From: {
                        Email: this.fromEmail, // ahmedshoura279@gmail.com
                        Name: this.fromName, // NGL-app-5
                    },
                    To: [
                        {
                            Email: to,
                        },
                    ],
                    Subject: title,
                    HTMLPart: body,
                },
            ],
        });
    }
}
exports.MailjetProvider = MailjetProvider;
