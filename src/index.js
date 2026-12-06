import { createLtcClient } from './client.js';
import { createKeySigner } from './key-signer.js';
import { createOperations, createTransIdFactory } from './operations.js';

export function createGateway(config, overrides = {}) {
  const client = overrides.client ?? createLtcClient(config);
  const signer = overrides.signer ?? createKeySigner(config);
  const nextTransId = overrides.nextTransId ?? createTransIdFactory(config.transIdPrefix);

  return createOperations({ client, signer, config, nextTransId });
}

export { createLtcClient } from './client.js';
export { loadConfig } from './config.js';
export { createKeySigner, parseKey, KeyError } from './key-signer.js';
export { createOperations, createTransIdFactory } from './operations.js';
export { SoapError } from './client.js';
export { ValidationError } from './validation.js';
