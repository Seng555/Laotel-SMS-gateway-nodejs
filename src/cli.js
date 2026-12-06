#!/usr/bin/env node
import process from 'node:process';
import { parseArgs } from 'node:util';
import { loadConfig } from './config.js';
import { createGateway } from './index.js';

const USAGE = `Usage: node src/cli.js <command> [options]

Commands
  balance            --to <msisdn>                  SIM wallet balance
  master-balance     --to <msisdn>                  balance of the master SIM
  sms                --to <msisdn> --message <text> send an SMS
  topup              --to <msisdn> --amount <n>     top up a SIM
  payment            --to <msisdn> --amount <n> --type <type>
  package            --type <pk_type> --code <pk_code>
  transaction        --id <trans_id>                status of a transaction
  cancel             --id <trans_id> --type <type>  cancel a transaction

The signature key is produced by the encrypt.jar file LTC provides, so a JVM
must be available. Configuration comes from .env or the environment.`;

const COMMANDS = {
  balance: (ops, options) => ops.checkBalance({ msisdn: options.to }),
  'master-balance': (ops, options) => ops.checkMasterSimBalance({ msisdn: options.to }),
  sms: (ops, options) => ops.sendSms({ msisdn: options.to, message: options.message }),
  topup: (ops, options) => ops.topup({ msisdn: options.to, amount: Number(options.amount) }),
  payment: (ops, options) =>
    ops.payment({ msisdn: options.to, amount: Number(options.amount), type: options.type }),
  package: (ops, options) => ops.buyPackage({ pkType: options.type, pkCode: options.code }),
  transaction: (ops, options) => ops.checkTransaction({ transId: options.id }),
  cancel: (ops, options) => ops.cancelTransaction({ transId: options.id, type: options.type }),
};

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function main(argv) {
  const [command, ...rest] = argv;

  if (!command || command === 'help' || command === '--help') {
    console.log(USAGE);
    return;
  }

  const handler = COMMANDS[command];
  if (!handler) {
    fail(`Unknown command "${command}".\n\n${USAGE}`);
    return;
  }

  const { values } = parseArgs({
    args: rest,
    options: {
      to: { type: 'string' },
      message: { type: 'string' },
      amount: { type: 'string' },
      type: { type: 'string' },
      code: { type: 'string' },
      id: { type: 'string' },
    },
    allowPositionals: false,
  });

  const gateway = createGateway(loadConfig());
  const { transId, result } = await handler(gateway, values);
  console.log(JSON.stringify({ command, transId, result }, null, 2));
}

main(process.argv.slice(2)).catch((error) => {
  fail(process.env.DEBUG ? (error.stack ?? String(error)) : error.message);
});
