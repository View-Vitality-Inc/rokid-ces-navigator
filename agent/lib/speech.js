/*
 * Speak a line once, then wait. Do not use speechSynthesis.speak: it has no
 * documented end event. Prefer synthesize plus SpeechAudioPlayer, and fall
 * back to a timed gate if playback cannot start.
 */

export function clipWords(text, limit) {
  const words = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const max = limit == null ? 8 : limit;
  return words.slice(0, max).join(' ');
}

export function timedGateMs(text) {
  const words = clipWords(text, 8).split(' ').filter(Boolean).length;
  return Math.max(1200, words * 400);
}

export async function speakOnce(text, opts) {
  const line = clipWords(text, 8);
  if (!line) return { mode: 'skip', line: '' };
  const runtime = opts || {};
  const synth = runtime.speechSynthesis || (typeof speechSynthesis !== 'undefined' ? speechSynthesis : null);
  const Utterance = runtime.SpeechSynthesisUtterance
    || (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
  const Player = runtime.SpeechAudioPlayer
    || (typeof SpeechAudioPlayer !== 'undefined' ? SpeechAudioPlayer : null);
  const wait = runtime.wait || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  if (synth && typeof synth.synthesize === 'function' && Utterance && Player) {
    let player = null;
    try {
      const task = await synth.synthesize(new Utterance(line));
      player = new Player(task);
      player.play();
      if (task && task.finished) await task.finished;
      else await wait(timedGateMs(line));
      return { mode: 'player', line };
    } catch (err) {
      await wait(timedGateMs(line));
      return { mode: 'timed', line, error: err && err.message ? err.message : String(err) };
    } finally {
      if (player && player.destroy) player.destroy();
    }
  }

  await wait(timedGateMs(line));
  return { mode: 'timed', line };
}
