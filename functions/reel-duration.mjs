import {CustomSource, Input, MP4, QTFF, WEBM} from 'mediabunny';

export async function readReelDuration(size, read, prefetchProfile = 'network') {
  let readError;
  const source = new CustomSource({
    getSize: () => size,
    read: async (start, end) => {
      try {
        return await read(start, end);
      } catch (error) {
        readError = error;
        throw error;
      }
    },
    prefetchProfile,
    handleUnhandledError: () => {}, // A speculative read may outlive the parser.
  });
  const input = new Input({source, formats: [MP4, QTFF, WEBM]});
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video || await video.computeDurationOrNull() === null) return null;
    const duration = Math.max(await input.computeDuration(), await input.getDurationFromMetadata() ?? 0);
    return Number.isFinite(duration) && duration > 0 ? duration : null;
  } catch {
    if (readError) throw readError;
    return null;
  } finally {
    input.dispose();
  }
}
