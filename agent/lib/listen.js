/*
 * In-page speech. SpeechRecognition.start() asks for the microphone and must
 * run during a user interaction. A final result is the only transcript used.
 * This helper never invents text.
 */

export function spokenQuery(text) {
  let query = String(text || '').replace(/\s+/g, ' ').trim();
  query = query.replace(/^(i'?m at|i am at|at|find|search for|take me to|go to|navigate to|where is)\s+/i, '');
  return query.trim();
}

export function finalTranscript(event) {
  if (!event || !event.results) return '';
  const index = event.resultIndex == null ? 0 : event.resultIndex;
  const result = event.results[index];
  if (!result || result.isFinal === false) return '';
  const best = result[0];
  return best && best.transcript ? String(best.transcript).trim() : '';
}

export function createPageListener(handlers, runtime) {
  const source = runtime || (typeof globalThis !== 'undefined' ? globalThis : {});
  const Ctor = source.SpeechRecognition;
  const onFinal = handlers && handlers.onFinal;
  const onError = handlers && handlers.onError;
  if (typeof Ctor !== 'function') {
    return {
      available: false,
      start() {
        return { ok: false, error: 'SpeechRecognition unavailable' };
      },
      abort() {},
    };
  }

  const recognition = new Ctor();
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  let active = false;

  recognition.onresult = (event) => {
    const text = finalTranscript(event);
    if (text && onFinal) onFinal(text);
  };
  recognition.onerror = (event) => {
    active = false;
    if (event && event.error === 'aborted') return;
    if (onError) onError(event);
  };
  recognition.onend = () => {
    active = false;
  };

  return {
    available: true,
    start() {
      if (active) return { ok: true };
      try {
        recognition.start();
        active = true;
        return { ok: true };
      } catch (err) {
        active = false;
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    },
    abort() {
      active = false;
      try {
        recognition.abort();
      } catch (err) {
        // The session may already have ended.
      }
    },
  };
}
