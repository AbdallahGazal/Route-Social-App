import Mailjet from "node-mailjet";
import { INotificationProvider } from "./notification.interface";

interface MailjetConfig {
  apiKey: string;
  apiSecret: string;
  fromEmail: string;
  fromName: string;
}

export class MailjetProvider implements INotificationProvider {
  public client: Mailjet;
  public readonly fromEmail: string;
  public readonly fromName: string;

  constructor(config: MailjetConfig) {
    this.client = new Mailjet({
      apiSecret: config.apiSecret,
      apiKey: config.apiKey,
    });
    this.fromName = config.fromName;
    this.fromEmail = config.fromEmail;
  }

  async send(to: string, title: string, body: string) {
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
