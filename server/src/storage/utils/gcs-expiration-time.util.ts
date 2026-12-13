const MILLISECONDS_PER_SECOND = 1000;

export function getGcsExpirationTimestamp(expiresInSeconds: number): number {
  return Date.now() + expiresInSeconds * MILLISECONDS_PER_SECOND;
}
