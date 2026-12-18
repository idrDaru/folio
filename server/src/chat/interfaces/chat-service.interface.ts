export interface IChatProps {
  sessionId: string;
  idempotencyKey: string;
  message: string;
}

export interface IStartSessionProps {
  idempotencyKey: string;
}

export interface IStartSession {
  id: string;
}
