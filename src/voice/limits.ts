/** The limits of a voice clip, for the website's recorder and for the server. No imports: the browser reads them too. */

/** The longest clip, in seconds. The website's recorder stops by itself two seconds earlier. */
export const CLIP_MAX_SECONDS = 30;
/** The largest clip, in bytes: 30 seconds of speech at 32 kbit/s is under 120 kB, so this is generous. */
export const CLIP_MAX_BYTES = 1024 * 1024;
