import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

const complete = { LTC_USER_ID: 'U1', LTC_PRIVATE_KEY: 'secret', LTC_SMS_HEADER: 'HDR' };

test('lists every missing variable at once', () => {
  assert.throws(() => loadConfig({}), {
    message: /Missing configuration: LTC_USER_ID, LTC_PRIVATE_KEY, LTC_SMS_HEADER/,
  });
});

test('applies the bank defaults so a .env only needs the credentials', () => {
  const config = loadConfig(complete);

  assert.equal(config.wsdlUrl, 'http://ltcservice.laotel.com:7720/Services.asmx?WSDL');
  assert.equal(config.jarPath, './smsjar/encrypt.jar');
  assert.equal(config.javaBin, 'java');
  assert.equal(config.timeoutMs, 20000);
  assert.equal(config.transIdPrefix, 'TEST');
});

test('lets the WSDL and the jar path be overridden', () => {
  const config = loadConfig({
    ...complete,
    LTC_WSDL: 'http://localhost:5577/Services.asmx?WSDL',
    LTC_JAR_PATH: 'D:/tools/encrypt.jar',
    LTC_TRANS_PREFIX: 'LIVE',
  });

  assert.equal(config.wsdlUrl, 'http://localhost:5577/Services.asmx?WSDL');
  assert.equal(config.jarPath, 'D:/tools/encrypt.jar');
  assert.equal(config.transIdPrefix, 'LIVE');
});

test('rejects a timeout that would break the request', () => {
  assert.throws(() => loadConfig({ ...complete, LTC_TIMEOUT_MS: 'soon' }), /LTC_TIMEOUT_MS must be a positive number/);
});
