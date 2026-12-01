import { useCallback, useRef, useState } from 'react';
import { toApiError } from '../api/errors';

export type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error';

/**
 * Wraps a one-shot submission (enquiry, form post). Guards against double
 * taps, surfaces a friendly error message and never auto-retries.
 */
export function useSubmit<A extends unknown[], R>(action: (...args: A) => Promise<R>) {
  const [status, setStatus] = useState<SubmitStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const busy = useRef(false);

  const submit = useCallback(
    async (...args: A): Promise<R | undefined> => {
      if (busy.current) return undefined;
      busy.current = true;
      setStatus('submitting');
      setErrorMessage('');
      try {
        const result = await action(...args);
        setStatus('success');
        return result;
      } catch (err) {
        setErrorMessage(toApiError(err).message);
        setStatus('error');
        return undefined;
      } finally {
        busy.current = false;
      }
    },
    [action],
  );

  const reset = useCallback(() => {
    setStatus('idle');
    setErrorMessage('');
  }, []);

  return { status, errorMessage, submit, reset, submitting: status === 'submitting' };
}
