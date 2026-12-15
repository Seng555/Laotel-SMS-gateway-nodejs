# Lao Telecom SMS gateway

A Node.js SOAP client and CLI for SMS, balance checks, top-ups, packages
and transaction lookups.

## Run the tests

```sh
npm ci
npm test
```

The [balance test](test/balance.test.js) serves a small WSDL on loopback,
calls the real SOAP library and checks the request and decoded response.
This catches integration mistakes that a mock can miss. For example,
`checkBalance` takes a callback while `checkBalanceAsync` returns a promise.
No JVM, carrier connection or credentials are needed for the tests.

## Signing a request

The signing input is `userId + transId + msisdn`. For operations without
a phone number, it ends after the transaction ID. The [signer](src/key-signer.js)
calls the vendor's `encrypt.jar` and reads the returned key. The SOAP header
contains `userid`, `key`, `trans_id` and `verson` (the vendor spelling).

A lookup or cancellation signs the requested transaction ID and sends that
same ID in the header. [Operation tests](test/operations.test.js) check this
invariant. Confirm the exact carrier contract against a test account before
sending live traffic.

The vendor tool accepts the key as a command-line argument. Use an isolated
runtime with restricted process access. Failure messages omit command arguments
and tool output.

## Using the CLI

Use Node.js 22 or 24 and a JVM for the vendor signing tool. Copy
`.env.example` to `.env` and configure `LTC_USER_ID`, `LTC_PRIVATE_KEY`,
`LTC_SMS_HEADER` and `LTC_WSDL`. The WSDL is required. If you previously
relied on the default, set the URL explicitly. Start with the carrier's
test environment and verify the service address in the WSDL.

```sh
node src/cli.js help
node src/cli.js balance --to 2000000000
node src/cli.js transaction --id TEST1234
```

The CLI prints `{ command, transId, result }`. A failed command reports the
error on stderr and exits with code 1.

```js
import { loadConfig, createGateway } from './src/index.js';

const gateway = createGateway(loadConfig());
const balance = await gateway.checkBalance({ msisdn: '2000000000' });
```

## Operational limits

- The client shares one WSDL load across concurrent calls. A failed load
  clears the cache so a later call can try again.
- Every transaction ID uses a prefix and a four-digit suffix. Each factory
  draws from 1,000 through 9,999 without replacement. The pool resets on
  restart. Multiple workers need distinct prefixes or a shared ID allocator.
- A timeout can occur after the carrier accepted a top-up. The client leaves
  retries to the caller. Check the transaction before repeating a charge.
- `checkBalanceSimMaster` signs with the phone number but sends only the header.
- The two JARs in `smsjar/` are vendor tools. The tests substitute a signer.
