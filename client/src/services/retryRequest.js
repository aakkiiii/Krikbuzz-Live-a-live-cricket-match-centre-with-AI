function isCanceled(error, signal) {
  return signal?.aborted || error?.name === 'CanceledError' || error?.name === 'AbortError';
}

function canRetry(error) {
  const status = error?.response?.status;
  return status === undefined || status === 429 || status >= 500;
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const error = new Error('The request was canceled');
      error.name = 'AbortError';
      reject(error);
      return;
    }

    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      const error = new Error('The request was canceled');
      error.name = 'AbortError';
      reject(error);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function retryRequest(operation, { attempts = 3, delays = [1000, 2500], signal } = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (signal?.aborted) {
      const error = new Error('The request was canceled');
      error.name = 'AbortError';
      throw error;
    }

    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1 || !canRetry(error) || isCanceled(error, signal)) throw error;
      await wait(delays[attempt] ?? delays.at(-1) ?? 0, signal);
    }
  }
  throw lastError;
}
