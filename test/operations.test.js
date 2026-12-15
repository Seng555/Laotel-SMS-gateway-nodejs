import test from 'node:test';
import assert from 'node:assert/strict';
import { createOperations, createTransIdFactory } from '../src/operations.js';
import { ValidationError } from '../src/validation.js';

const config = { userId: 'U1', smsHeader: 'HDR', transIdPrefix: 'TEST', wsdlUrl: 'http://example', timeoutMs: 1000 };

function build(overrides = {}) {
  const calls = [];
  const signed = [];
  const client = {
    async call(operation, args) {
      calls.push({ operation, args });
      return { ok: true };
    },
  };
  const signer = async (data) => {
    signed.push(data);
    return `KEY(${data})`;
  };
  const nextTransId = () => 'TEST1234';
  const ops = createOperations({ client, signer, config, nextTransId, ...overrides });

  return { ops, calls, signed };
}

test('checkBalance signs user, transaction and phone, then sends the phone', async () => {
  const { ops, calls, signed } = build();

  const { transId } = await ops.checkBalance({ msisdn: '2057779422' });

  assert.equal(transId, 'TEST1234');
  assert.deepEqual(signed, ['U1TEST12342057779422']);
  assert.equal(calls[0].operation, 'checkBalance');
  assert.deepEqual(calls[0].args, {
    msg: { header: { userid: 'U1', key: 'KEY(U1TEST12342057779422)', trans_id: 'TEST1234', verson: '' }, msisdn: '2057779422' },
  });
});

test('sendSms carries the header, the message and the configured sender', async () => {
  const { ops, calls } = build();

  await ops.sendSms({ msisdn: '2057779422', message: 'Hello' });

  assert.equal(calls[0].operation, 'sendSMS');
  assert.equal(calls[0].args.headerSMS, 'HDR');
  assert.equal(calls[0].args.message, 'Hello');
  assert.equal(calls[0].args.msisdn, '2057779422');
});

test('topup and payment reject amounts that cannot be charged', async () => {
  const { ops, calls } = build();

  await assert.rejects(() => ops.topup({ msisdn: '2057779422', amount: 0 }), ValidationError);
  await assert.rejects(() => ops.payment({ msisdn: '2057779422', amount: 1.5, type: 'BILL' }), ValidationError);
  assert.equal(calls.length, 0);
});

test('cancelTransaction sends the requested transaction id and type', async () => {
  const { ops, calls } = build();

  await ops.cancelTransaction({ transId: 'TEST9999', type: 'TOPUP' });

  assert.equal(calls[0].operation, 'cancelTransaction');
  assert.equal(calls[0].args.msg.trans_id, 'TEST9999');
  assert.equal(calls[0].args.msg.header.trans_id, 'TEST9999');
  assert.equal(calls[0].args.msg.type, 'TOPUP');
});

test('checkTransaction asks about the given id', async () => {
  const { ops, calls } = build();

  await ops.checkTransaction({ transId: 'TEST8888' });

  assert.equal(calls[0].operation, 'checkTransaction');
  assert.equal(calls[0].args.msg.header.trans_id, 'TEST8888');
});

test('the master SIM balance signs with the phone but does not send it', async () => {
  const { ops, calls, signed } = build();

  await ops.checkMasterSimBalance({ msisdn: '2057964545' });

  assert.deepEqual(signed, ['U1TEST12342057964545']);
  assert.equal(calls[0].operation, 'checkBalanceSimMaster');
  assert.equal(calls[0].args.msg.msisdn, undefined);
});

test('bad phone numbers and long messages are rejected before any call', async () => {
  const { ops, calls } = build();

  await assert.rejects(() => ops.checkBalance({ msisdn: '+856 20' }), ValidationError);
  await assert.rejects(() => ops.sendSms({ msisdn: '2057779422', message: 'x'.repeat(161) }), ValidationError);
  await assert.rejects(() => ops.buyPackage({ pkType: '', pkCode: 'CODE' }), ValidationError);
  assert.equal(calls.length, 0);
});

test('transaction ids stay unique inside a process', () => {
  const nextTransId = createTransIdFactory('TEST');
  const ids = new Set(Array.from({ length: 9000 }, () => nextTransId()));

  assert.equal(ids.size, 9000);
  assert.throws(nextTransId, /transaction id/);
  for (const id of ids) assert.match(id, /^TEST\d{4}$/);
});

for (const operation of ['checkTransaction', 'cancelTransaction']) {
  test(operation + ' signs and reports the transaction ID sent in the header', async () => {
    const { ops, calls, signed } = build();
    const response = await ops[operation]({ transId: 'TEST9876', type: 'TOPUP' });
    const sent = calls[0].args.msg.header.trans_id;
    assert.equal(sent, 'TEST9876');
    assert.deepEqual(signed, [config.userId + sent]);
    assert.equal(response.transId, sent);
  });
}

test('charging rejects amounts outside the safe integer range', async () => {
  const { ops, calls } = build();
  await assert.rejects(ops.topup({ msisdn: '2000000000', amount: 2 ** 53 }), ValidationError);
  assert.deepEqual(calls, []);
});
