export interface INotificationProvider {
  send(
    to: string,
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<void>;
  sendMany?(
    tokens: string[],
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<void>;
}
