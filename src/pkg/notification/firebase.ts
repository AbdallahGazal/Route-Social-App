import { getMessaging, Message } from "firebase-admin/messaging";
import { App, cert, initializeApp } from "firebase-admin/app";
import { INotificationProvider } from "./notification.interface";
export class FirebaseProvider implements INotificationProvider {
  private readonly client: App;
  constructor(config: any) {
    this.client = initializeApp({
      credential: cert(config),
    });
  }

  async send(to: string, title: string, body: string) {
    const message: Message = {
      token: to,
      notification: {
        title,
        body,
      },
    };
    await getMessaging(this.client).send(message);
  }
}
