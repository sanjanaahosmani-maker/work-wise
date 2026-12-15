/**
 * Downsamples mono Float32 PCM chunks to 16 kHz and encodes a valid 16-bit PCM WAV Blob.
 * Produces complete, self-contained WAV headers on every snapshot so Whisper never sees
 * truncated container headers mid-recording.
 */
export function encodeMonoWav(
  chunks: Float32Array[],
  inputSampleRate: number,
  targetSampleRate = 16000
): Blob {
  let totalLength = 0;
  for (const chunk of chunks) {
    totalLength += chunk.length;
  }

  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  const ratio = inputSampleRate > targetSampleRate ? inputSampleRate / targetSampleRate : 1;
  const outputRate = ratio > 1 ? targetSampleRate : inputSampleRate;
  const outputLength = Math.max(1, Math.floor(merged.length / ratio));

  const buffer = new ArrayBuffer(44 + outputLength * 2);
  const view = new DataView(buffer);

  const writeString = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + outputLength * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, outputRate, true);
  view.setUint32(28, outputRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, 'data');
  view.setUint32(40, outputLength * 2, true);

  let writePos = 44;
  for (let i = 0; i < outputLength; i += 1) {
    const srcIdx = Math.min(merged.length - 1, Math.floor(i * ratio));
    const sample = Math.max(-1, Math.min(1, merged[srcIdx] ?? 0));
    view.setInt16(writePos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    writePos += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
