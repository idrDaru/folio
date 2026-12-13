import { describe, expect, it } from '@jest/globals';
import { unescapeMultilineConfig } from '../../utils/unescape-multiline-config.util';

describe('unescapeMultilineConfig', () => {
  it('converts escaped newline sequences in a private key to real newlines', () => {
    const lines = [
      '-----BEGIN PRIVATE KEY-----',
      'first-key-line',
      'second-key-line',
      '-----END PRIVATE KEY-----',
      '',
    ];

    expect(unescapeMultilineConfig(lines.join('\\n'))).toBe(lines.join('\n'));
  });

  it('leaves an already multiline value unchanged', () => {
    const value = [
      '-----BEGIN PRIVATE KEY-----',
      'key-line',
      '-----END PRIVATE KEY-----',
    ].join('\n');

    expect(unescapeMultilineConfig(value)).toBe(value);
  });

  it('preserves blank lines represented by consecutive escaped newlines', () => {
    expect(unescapeMultilineConfig('first\\n\\nsecond')).toBe(
      'first\n\nsecond',
    );
  });

  it('does not interpret unrelated escape sequences', () => {
    const value = 'tab\\tcarriage-return\\rbackslash\\\\';

    expect(unescapeMultilineConfig(value)).toBe(value);
  });

  it('returns an empty string unchanged', () => {
    expect(unescapeMultilineConfig('')).toBe('');
  });
});
