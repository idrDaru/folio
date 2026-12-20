export interface ISaveChatProps {
  sessionId: string;
  idempotencyKey: string;
  message: string;
}
