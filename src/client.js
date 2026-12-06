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
      timeout: timeoutMs,
      connection_timeout: timeoutMs,
    }).catch((error) => {
      clientPromise = null;
      throw new SoapError(`cannot load ${wsdlUrl}: ${error.message}`, error);
    });
    return clientPromise;
  }

  return {
    async call(operation, args) {
      const client = await getClient();
      if (typeof client[operation] !== 'function') {
        throw new SoapError(`the WSDL does not expose ${operation}`);
      }

      try {
        const [result] = await client[operation](args);
        return result;
      } catch (error) {
        throw new SoapError(`${operation} failed: ${error.message}`, error);
      }
    },
  };
}
