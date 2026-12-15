import { createClientAsync } from 'soap';

export class SoapError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'SoapError';
    this.cause = cause;
  }
}

export function createLtcClient({ wsdlUrl, timeoutMs, createClient = createClientAsync }) {
  let clientPromise = null;

  function getClient() {
    clientPromise ??= createClient(wsdlUrl, {
      wsdl_options: { timeout: timeoutMs },
    }).catch((error) => {
      clientPromise = null;
      throw new SoapError(`cannot load ${wsdlUrl}: ${error.message}`, error);
    });
    return clientPromise;
  }

  return {
    async call(operation, args) {
      const client = await getClient();
      // node-soap exposes both a callback method and its Promise counterpart.
      const method = operation.endsWith('Async') ? operation : operation + 'Async';
      if (typeof client[method] !== 'function') {
        throw new SoapError(`the WSDL does not expose ${operation}`);
      }

      try {
        const [result] = await client[method](args, { timeout: timeoutMs });
        return result;
      } catch (error) {
        throw new SoapError(`${operation} failed: ${error.message}`, error);
      }
    },
  };
}
