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

  async send(to: string, title: string, body: string, data?: Record<string, string>) {
    const message: Message = {
      token: to,
      notification: {
        title,
        body,
      },
      ...(data ? { data } : {}),
    };
    await getMessaging(this.client).send(message);
  }

  async sendMany(
    tokens: string[],
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<void> {
    const uniqueTokens = [...new Set(tokens.filter(Boolean))];
    for (let offset = 0; offset < uniqueTokens.length; offset += 500) {
      const batch = uniqueTokens.slice(offset, offset + 500);
      const response = await getMessaging(this.client).sendEachForMulticast({
        tokens: batch,
        notification: { title, body },
        ...(data ? { data } : {}),
      });
      if (response.failureCount > 0) {
        console.error(
          `[FirebaseProvider] ${response.failureCount} of ${batch.length} notification sends failed`,
        );
      }
    }
  }
}
