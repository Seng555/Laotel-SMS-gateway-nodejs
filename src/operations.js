import { randomInt } from 'node:crypto';
import { ValidationError } from './validation.js';

const MSISDN_PATTERN = /^\d{8,15}$/;

function assertMsisdn(msisdn) {
  if (typeof msisdn !== 'string' || !MSISDN_PATTERN.test(msisdn)) {
    throw new ValidationError('msisdn must be 8 to 15 digits, without spaces or a plus sign');
  }
}

function assertAmount(amount) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new ValidationError('amount must be a positive integer in the smallest currency unit');
  }
}

function assertText(value, field, maxLength = 160) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${field} is required`);
  }
  if (value.length > maxLength) {
    throw new ValidationError(`${field} must be at most ${maxLength} characters`);
  }
}

export function createTransIdFactory(prefix = 'TEST') {
  const used = new Set();

  return function nextTransId() {
    for (let attempt = 0; attempt < 100; attempt++) {
      const id = `${prefix}${randomInt(1000, 10000)}`;
      if (!used.has(id)) {
        used.add(id);
        return id;
      }
    }
    throw new Error('could not allocate a unique transaction id');
  };
}

export function createOperations({ client, signer, config, nextTransId = createTransIdFactory(config.transIdPrefix) }) {
  async function header(msisdn = null) {
    const transId = nextTransId();
    const key = await signer(`${config.userId}${transId}${msisdn ?? ''}`);

    return {
      transId,
      header: {
        userid: config.userId,
        key,
        trans_id: transId,
        verson: '',
      },
    };
  }

  return {
    async checkBalance({ msisdn }) {
      assertMsisdn(msisdn);
      const { transId, header: auth } = await header(msisdn);
      return {
        transId,
        result: await client.call('checkBalance', { msg: { header: auth, msisdn } }),
      };
    },

    async checkMasterSimBalance({ msisdn }) {
      assertMsisdn(msisdn);
      const { transId, header: auth } = await header(msisdn);
      return {
        transId,
        result: await client.call('checkBalanceSimMaster', { msg: auth }),
      };
    },

    async sendSms({ msisdn, message }) {
      assertMsisdn(msisdn);
      assertText(message, 'message');
      const { transId, header: auth } = await header(msisdn);
      return {
        transId,
        result: await client.call('sendSMS', {
          header: auth,
          msisdn,
          headerSMS: config.smsHeader,
          message,
        }),
      };
    },

    async topup({ msisdn, amount }) {
      assertMsisdn(msisdn);
      assertAmount(amount);
      const { transId, header: auth } = await header(msisdn);
      return {
        transId,
        result: await client.call('topup', { msg: { header: auth, msisdn, amount } }),
      };
    },

    async payment({ msisdn, amount, type }) {
      assertMsisdn(msisdn);
      assertAmount(amount);
      assertText(type, 'type', 60);
      const { transId, header: auth } = await header(msisdn);
      return {
        transId,
        result: await client.call('Payment', { msg: { header: auth, type, msisdn, amount } }),
      };
    },

    async buyPackage({ pkType, pkCode }) {
      assertText(pkType, 'pkType', 60);
      assertText(pkCode, 'pkCode', 60);
      const { transId, header: auth } = await header();
      return {
        transId,
        result: await client.call('buyPackage', { msg: { header: auth, pk_type: pkType, pk_code: pkCode } }),
      };
    },

    async checkTransaction({ transId }) {
      assertText(transId, 'transId', 40);
      const { transId: signedId, header: auth } = await header();
      return {
        transId: signedId,
        result: await client.call('checkTransaction', { msg: { header: { ...auth, trans_id: transId } } }),
      };
    },

    async cancelTransaction({ transId, type }) {
      assertText(transId, 'transId', 40);
      assertText(type, 'type', 60);
      const { transId: signedId, header: auth } = await header();
      return {
        transId: signedId,
        result: await client.call('cancelTransaction', {
          msg: { header: { ...auth, trans_id: transId }, trans_id: transId, type },
        }),
      };
    },
  };
}
