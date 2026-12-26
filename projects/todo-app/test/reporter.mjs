// Compact node:test reporter: prints only failures and the totals.
import { resolve } from 'node:path';

export default async function* reporter(source) {
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  const stderr = new Map();
  for await (const { type, data } of source) {
    if (type === 'test:stderr') {
      const file = resolve(data.file);
      stderr.set(file, (stderr.get(file) ?? '') + data.message);
    }
    if ((type !== 'test:pass' && type !== 'test:fail') || data.details?.type === 'suite') continue;
    if (data.skip !== undefined || data.todo !== undefined) {
      skipped++;
    } else if (type === 'test:pass') {
      passed++;
    } else {
      failed++;
      const error = data.details.error;
      const cause = error?.cause ?? error;
      yield `FAIL ${data.name} (${data.file}:${data.line})\n${cause?.message ?? cause}\n`;
      // A file that crashes on load reports its reason only on stderr.
      if ((cause?.message ?? cause) === 'test failed') {
        const lines = (stderr.get(resolve(data.file)) ?? '').split('\n');
        yield `${lines.filter((line) => line.trim() && !/^\s+at /.test(line)).slice(-12).join('\n')}\n`;
      }
      yield '\n';
    }
  }
  yield `${passed} passed, ${failed} failed, ${skipped} skipped\n`;
}
