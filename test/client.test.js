
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLtcClient, SoapError } from '../src/client.js';

test('concurrent calls share the WSDL and pass a timeout to each operation', async () => {
  let loads = 0;
  const client = createLtcClient({
    wsdlUrl: 'local.wsdl',
    timeoutMs: 2500,
    async createClient(url, options) {
      loads++;
      assert.equal(options.wsdl_options.timeout, 2500);
      return { async balanceAsync(args, request) {
        assert.equal(request.timeout, 2500);
        return [args.id];
      } };
    },
  });
  const responses = await Promise.all([1, 2].map((id) => client.call('balanceAsync', { id })));
  assert.deepEqual(responses, [1, 2]);
  assert.equal(loads, 1);
});

test('a failed WSDL load can be retried', async () => {
  let loads = 0;
  const client = createLtcClient({
    wsdlUrl: 'local.wsdl',
    timeoutMs: 1000,
    async createClient() {
      if (++loads === 1) throw new Error('timeout');
      return { async balanceAsync() { return [42]; } };
    },
  });
  await assert.rejects(client.call('balanceAsync', {}), SoapError);
  assert.equal(await client.call('balanceAsync', {}), 42);
  assert.equal(loads, 2);
});
