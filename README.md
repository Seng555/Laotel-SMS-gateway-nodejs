# Lao Telecom SMS gateway

A SOAP client and CLI for the Lao Telecom services I had to wire into an internal tool:
send an SMS, check a SIM wallet, top up a number, buy a package, and look up or cancel a
transaction.

The original code was eight near-identical scripts. Each one built its own transaction id,
signed it, opened a SOAP client and printed the raw response. Nothing validated input,
nothing surfaced a failure, and `cancelTransac.mjs` referenced a variable that did not
exist, so that one never ran at all. This is the same integration with the duplication
removed and the failure paths actually handled.

## How the authentication works

LTC does not take a static API key. For every request you build a string:

```
userId + transId + msisdn
```

and sign it with the `encrypt.jar` tool they provide:

```bash
java -jar ./smsjar/encrypt.jar "<userId><transId><msisdn>" "<privateKey>"
```

The jar prints `key:<value>` and that value goes into the SOAP header together with the
`userid`, the same `trans_id`, and an empty `verson` field (their spelling). Because the
signature covers the transaction id and the phone number, both have to match what the SOAP
body sends or the bank rejects the call.

That dependency on a JVM is the awkward part of this integration. It is the vendor's design,
not a choice, so the code isolates it in `src/key-signer.js` and injects the runner, which is
what lets the tests run without Java.

## Layout

```
src/config.js       env loading and validation, fails once with every missing key
src/key-signer.js   runs the jar, parses the key, turns a failure into a readable error
src/client.js       promise wrapper around the SOAP client, one WSDL load, timeouts
src/operations.js   the eight operations: input rules plus SOAP payloads
src/cli.js          command line entry
src/index.js        createGateway(), the composition used by the CLI and by other code
test/               config, key parsing/signing and every operation against a fake SOAP client
smsjar/             the encrypt/decrypt tools provided by LTC
```

`operations.js` knows the payload shapes; `client.js` knows how to talk SOAP; `config.js`
knows nothing about either. Tests replace the client and the signer, so the suite runs in
milliseconds and never touches the network.

## Setup

Node 20.11 or newer, plus a JVM on the PATH for the signing jar.

```bash
npm install
cp .env.example .env     # LTC_USER_ID, LTC_PRIVATE_KEY, LTC_SMS_HEADER
node src/cli.js help
```

The WSDL defaults to the production endpoint. Point `LTC_WSDL` at the test endpoint
(`:5577`) while integrating.

## Usage

```bash
node src/cli.js balance        --to 2057779422
node src/cli.js sms            --to 2057779422 --message "Your order is ready"
node src/cli.js topup          --to 2057779422 --amount 10000
node src/cli.js payment        --to 2057779422 --amount 10000 --type BILL
node src/cli.js package        --type pk_type --code pk_code
node src/cli.js transaction    --id TEST1234
node src/cli.js cancel         --id TEST1234 --type TOPUP
```

Each command prints `{ command, transId, result }`, where `result` is the SOAP response
untouched. Anything unexpected goes to stderr with exit code 1.

From another module:

```js
import { loadConfig, createGateway } from './src/index.js';

const ltc = createGateway(loadConfig());
await ltc.sendSms({ msisdn: '2057779422', message: 'Hello' });
```

## Tests

```bash
npm test
```

The suite covers the parts that break in production: signing input built from the same
values that go into the body, the key parser surviving the jar's log noise, a failing jar
becoming a readable error, validation of phone numbers, amounts and message length, the
cancel and transaction lookup using the id the caller asked about, and transaction ids
staying unique inside one process.

## Notes and limits

- `checkBalanceSimMaster` signs with a phone number but sends only the header. That is what
  the vendor's sample does; the phone is passed explicitly instead of being hardcoded.
- Transaction ids are `PREFIX` plus four digits, the format LTC's samples use. The factory
  keeps a set per process to avoid repeats, but ids restart after a restart. If two instances
  run side by side, give them different `LTC_TRANS_PREFIX`.
- The SOAP client is created once and reused. There is no retry logic: a timeout is reported
  to the caller, because blindly retrying a top-up is worse than failing.
- The jars in `smsjar/` are the vendor's, unmodified.
