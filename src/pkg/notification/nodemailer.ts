import { createTransport, Transporter } from "nodemailer";
import { INotificationProvider } from "./notification.interface";

interface INodemailerConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromEmail: string;
}

export class NodemailerProvider implements INotificationProvider {
  public client: Transporter;
  public readonly fromEmail: string;

  constructor(config: INodemailerConfig) {
    this.client = createTransport({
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

  async send(to: string, title: string, body: string) {
    await this.client.sendMail({
      from: this.fromEmail,
      to: to,
      subject: title,
      html: body,
    });
  }
}
