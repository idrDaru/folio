import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { getGcsExpirationTimestamp } from '../../utils/gcs-expiration-time.util';

describe('getGcsExpirationTimestamp', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    { expiresInSeconds: 1, expectedOffset: 1_000 },
    { expiresInSeconds: 60, expectedOffset: 60_000 },
    { expiresInSeconds: 21_600, expectedOffset: 21_600_000 },
    { expiresInSeconds: 604_800, expectedOffset: 604_800_000 },
  ])(
    'converts $expiresInSeconds seconds to an absolute millisecond timestamp',
    ({ expiresInSeconds, expectedOffset }) => {
      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      expect(getGcsExpirationTimestamp(expiresInSeconds)).toBe(
        now + expectedOffset,
      );
    },
  );
});
