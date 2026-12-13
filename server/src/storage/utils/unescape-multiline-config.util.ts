export function unescapeMultilineConfig(val: string): string {
  return val.replace(/\\n/g, '\n');
}
