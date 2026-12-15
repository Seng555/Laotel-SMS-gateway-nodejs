import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeySigner, KeyError, parseKey } from '../src/key-signer.js';

test('reads the key from the label the jar prints', () => {
  assert.equal(parseKey('key:ABC123\n'), 'ABC123');
  assert.equal(parseKey('Key = ABC123\n'), 'ABC123');
  assert.equal(parseKey('some log line\nkey: ABC123\r\n'), 'ABC123');
});

test('falls back to the last non-empty line', () => {
  assert.equal(parseKey('starting\nABC123\n\n'), 'ABC123');
});

test('refuses empty output instead of returning a blank key', () => {
  assert.throws(() => parseKey('   \n'), KeyError);
});

test('signs the payload with the jar and resolves the parsed key', async () => {
  const calls = [];
  const runProgram = (bin, args, options, callback) => {
    calls.push({ bin, args, options });
    callback(null, 'key:SIGNED\n', '');
  };
  const sign = createKeySigner({ javaBin: 'java', jarPath: './smsjar/encrypt.jar', privateKey: 'secret', runProgram });

  assert.equal(await sign('U1TEST12342057779422'), 'SIGNED');
  assert.deepEqual(calls[0].args, ['-jar', './smsjar/encrypt.jar', 'U1TEST12342057779422', 'secret']);
});

test('a missing runtime gives an actionable error', async () => {
  const runProgram = (bin, args, options, callback) => callback(Object.assign(new Error('java'), { code: 'ENOENT' }), '', 'java: not found');
  const sign = createKeySigner({ javaBin: 'java', jarPath: 'x.jar', privateKey: 'secret', runProgram });

  await assert.rejects(() => sign('payload'), /java executable not found/i);
});

test('the command line and stderr cannot leak signing inputs on failure', async () => {
  for (const stderr of ['', 'failed to sign sensitive-input']) {
    const sign = createKeySigner({
      javaBin: 'java', jarPath: 'example.jar', privateKey: 'dummy-key',
      runProgram(bin, args, options, done) {
        done(new Error(bin + ' ' + args.join(' ')), '', stderr);
      },
    });
    await assert.rejects(sign('sensitive-input'), (error) => {
      assert.ok(error instanceof KeyError);
      assert.doesNotMatch(error.message, /sensitive-input|dummy-key/);
      return true;
    });
  }
});
