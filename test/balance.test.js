import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import test from 'node:test';
import { createLtcClient } from '../src/client.js';
import { createOperations } from '../src/operations.js';

test('balance goes through the generated SOAP method and returns the decoded body', async (t) => {
  const wsdl = await readFile(new URL('./fixtures/balance.wsdl', import.meta.url), 'utf8');
  let request = '';
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'text/xml');
    if (req.method === 'GET') {
      res.end(wsdl.replace(':PORT/', ':' + server.address().port + '/'));
      return;
    }
    for await (const chunk of req) request += chunk;
    res.end('<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/">' +
      '<s:Body><ltc:checkBalanceResponse xmlns:ltc="urn:test:ltc">' +
      '<balance>25000</balance></ltc:checkBalanceResponse></s:Body></s:Envelope>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const wsdlUrl = 'http://127.0.0.1:' + server.address().port + '/balance?wsdl';
  const ops = createOperations({
    client: createLtcClient({ wsdlUrl, timeoutMs: 3000 }),
    config: { userId: 'demo' },
    nextTransId: () => 'TEST1234',
    signer: async () => 'testSignature',
  });

  const { result } = await ops.checkBalance({ msisdn: '2000000000' });
  assert.equal(result.balance, 25000);
  assert.match(request, />TEST1234</);
  assert.match(request, />testSignature</);
  assert.match(request, />2000000000</);
});
