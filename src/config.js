import process from 'node:process';
import { config as loadDotenv } from 'dotenv';

loadDotenv();

const REQUIRED = ['LTC_USER_ID', 'LTC_PRIVATE_KEY', 'LTC_SMS_HEADER'];

const DEFAULTS = {
  LTC_WSDL:
    'http://ltcservice.laotel.com:7720/Services.asmx?WSDL',
  LTC_JAVA_BIN: 'java',
  LTC_JAR_PATH: './smsjar/encrypt.jar',
  LTC_TIMEOUT_MS: '20000',
  LTC_TRANS_PREFIX: 'TEST',
};

function read(source, key) {
  const value = source[key] ?? DEFAULTS[key];
  return value == null ? undefined : String(value).trim();
}

export function loadConfig(source = process.env) {
  const missing = REQUIRED.filter((key) => !read(source, key));
  if (missing.length > 0) {
    throw new Error(
      `Missing configuration: ${missing.join(', ')}. Copy .env.example to .env and use the values LTC gave you.`,
    );
  }

  const timeoutMs = Number(read(source, 'LTC_TIMEOUT_MS'));
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('LTC_TIMEOUT_MS must be a positive number of milliseconds');
  }

  return {
    wsdlUrl: read(source, 'LTC_WSDL'),
    userId: read(source, 'LTC_USER_ID'),
    privateKey: read(source, 'LTC_PRIVATE_KEY'),
    smsHeader: read(source, 'LTC_SMS_HEADER'),
    javaBin: read(source, 'LTC_JAVA_BIN'),
    jarPath: read(source, 'LTC_JAR_PATH'),
    timeoutMs,
    transIdPrefix: read(source, 'LTC_TRANS_PREFIX'),
  };
}
