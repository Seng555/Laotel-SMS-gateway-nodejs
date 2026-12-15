import { execFile } from 'node:child_process';

const KEY_PATTERN = /key\s*[:=]\s*([^\s"']+)/i;

export class KeyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'KeyError';
  }
}

export function parseKey(output) {
  const match = KEY_PATTERN.exec(output);
  if (match) return match[1];

  const trimmed = output.trim();
  if (trimmed.length === 0) throw new KeyError('the signing tool returned no output');

  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return lines[lines.length - 1].trim();
}

export function createKeySigner({ javaBin, jarPath, privateKey, runProgram = execFile }) {
  if (!javaBin || !jarPath) throw new KeyError('javaBin and jarPath are required');

  return function sign(payload) {
    return new Promise((resolve, reject) => {
      runProgram(javaBin, ['-jar', jarPath, payload, privateKey], { timeout: 20_000 }, (error, stdout) => {
        if (error) {
          // execFile errors can include the whole command, including the private key.
          const detail = error.code === 'ENOENT' ? 'Java executable not found'
            : error.killed ? 'signing timed out' : 'signing tool exited unsuccessfully';
          reject(new KeyError(`signing failed: ${detail}`));
          return;
        }

        try {
          resolve(parseKey(String(stdout)));
        } catch (parseError) {
          reject(parseError);
        }
      });
    });
  };
}
