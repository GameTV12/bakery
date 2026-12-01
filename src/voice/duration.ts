/**
 * What a clip of speech is and how long it runs, read from its own bytes: the container is told by its first bytes (never
 * by a header the client sends) and the length by the timestamps of the audio data (the blocks, the granule positions,
 * the sample durations), because a MediaRecorder's WebM has no Duration at all. Those timestamps are still the client's:
 * nothing decodes the audio, so a forged file can say 3 seconds and hold more. What bounds it is the 1 MB cap and the rate
 * limit, not this reader. Nothing here loops without end on garbage or a cut file: every read is checked against the end
 * of the data, and every step of a walk moves forward. Anything this reader does not know how to measure safely is null.
 */

export type ClipInfo = { type: "audio/webm" | "audio/mp4" | "audio/ogg"; seconds: number };

/** A big-endian whole number of `size` bytes at `at`, or -1 when it is not all there. (Numbers, not bit operations: 8 bytes fit in 53 bits for any real file.) */
function uint(b: Uint8Array, at: number, size: number): number {
  if (at < 0 || at + size > b.length) return -1;
  let value = 0;
  for (let i = 0; i < size; i++) value = value * 256 + b[at + i];
  return value;
}

const tag = (b: Uint8Array, at: number, text: string): boolean => at >= 0 && at + text.length <= b.length && [...text].every((c, i) => b[at + i] === c.charCodeAt(0));

/** Reads a clip; null for anything that is not WebM, MP4 or Ogg, cannot be read, or has no audio data. */
export function readClip(bytes: Uint8Array): ClipInfo | null {
  try {
    let found: ClipInfo | null = null;
    if (uint(bytes, 0, 4) === 0x1a45dfa3) found = withSeconds("audio/webm", webmSeconds(bytes));
    else if (tag(bytes, 0, "OggS")) found = withSeconds("audio/ogg", oggSeconds(bytes));
    else if (tag(bytes, 4, "ftyp")) found = withSeconds("audio/mp4", mp4Seconds(bytes));
    return found;
  } catch {
    return null;
  }
}

const withSeconds = (type: ClipInfo["type"], seconds: number | null): ClipInfo | null => (seconds !== null && seconds > 0 && Number.isFinite(seconds) ? { type, seconds } : null);

// ── WebM (EBML) ─────────────────────────────────────────────────────────────

const EBML = { segment: 0x18538067, info: 0x1549a966, scale: 0x2ad7b1, cluster: 0x1f43b675, time: 0xe7, group: 0xa0, block: 0xa1, simpleBlock: 0xa3, blockDuration: 0x9b };

/** The length of an EBML number from its first byte (1 to 8), 0 for a byte with no marker. */
const vintLength = (first: number): number => (first === 0 ? 0 : Math.clz32(first) - 23);

/**
 * Walks the elements flat: the ones that hold what we need (Segment, Info, Cluster, BlockGroup) are entered, whatever size
 * they claim (MediaRecorder writes an unknown size for the Segment and the Clusters), and every other element is skipped
 * by its size. The length is the latest block's time (the Cluster's timecode plus the block's own) in milliseconds: a
 * TimecodeScale other than the 1 ms that MediaRecorder writes, and a block with lacing (several frames in one), are null.
 */
function webmSeconds(b: Uint8Array): number | null {
  let at = 0;
  let clusterTime = 0;
  let latest = -1;
  while (at < b.length) {
    const idLength = vintLength(b[at]);
    if (idLength === 0 || idLength > 4) return null;
    const id = uint(b, at, idLength);
    const sizeLength = vintLength(b[at + idLength] ?? 0);
    if (id < 0 || sizeLength === 0) break;
    // The size without its length marker, in two parts so that 8 bytes lose nothing; all ones means unknown.
    const high = b[at + idLength] & (0xff >> sizeLength);
    const rest = sizeLength > 1 ? uint(b, at + idLength + 1, sizeLength - 1) : 0;
    if (rest < 0) break;
    const size = high * 256 ** (sizeLength - 1) + rest;
    const unknown = size === 2 ** (7 * sizeLength) - 1;
    const start = at + idLength + sizeLength;
    if (id === EBML.segment || id === EBML.info || id === EBML.cluster || id === EBML.group) {
      at = start;
      continue;
    }
    if (unknown || start + size > b.length) {
      // A last element that was cut: its start can still be read, nothing after it can.
      if (id === EBML.simpleBlock || id === EBML.block) {
        const time = blockTime(b, start, clusterTime);
        if (time === null) return null;
        latest = Math.max(latest, time);
      }
      break;
    }
    if (id === EBML.scale) {
      if (uint(b, start, size) !== 1_000_000) return null;
    } else if (id === EBML.time) clusterTime = uint(b, start, size);
    else if (id === EBML.simpleBlock || id === EBML.block) {
      const time = blockTime(b, start, clusterTime);
      if (time === null) return null;
      latest = Math.max(latest, time);
    } else if (id === EBML.blockDuration && latest >= 0) latest += uint(b, start, size);
    at = start + size;
  }
  return latest < 0 ? null : latest / 1000;
}

/**
 * The time of a block: the Cluster's timecode plus the block's signed 16 bit offset, which follows the track number.
 * -1 when it is cut, null when the block has lacing (its flags byte follows the offset).
 */
function blockTime(b: Uint8Array, start: number, clusterTime: number): number | null {
  const trackLength = vintLength(b[start] ?? 0);
  const offset = uint(b, start + trackLength, 2);
  if (trackLength === 0 || offset < 0) return -1;
  const flags = uint(b, start + trackLength + 2, 1); // -1 when the block is cut right after its time
  if (flags >= 0 && (flags & 0x06) !== 0) return null;
  return clusterTime + (offset >= 0x8000 ? offset - 0x10000 : offset);
}

// ── Ogg ─────────────────────────────────────────────────────────────────────

/**
 * The sum, over the chained streams, of the last granule position (in 48 kHz samples) minus the pre-skip of the stream's
 * OpusHead, in seconds. A page of a stream begins with "OggS", its 27 byte header says how many segments follow, and the
 * granule is -1 on a page where no packet ends. Only Opus is read: the first page of a stream must carry an OpusHead.
 * The data must be whole pages to its end: junk between streams, bytes after the last page or a cut page are null.
 */
function oggSeconds(b: Uint8Array): number | null {
  let at = 0;
  let samples = 0;
  let granule = -1;
  let preSkip = 0;
  let streams = 0;
  const closeStream = () => {
    if (streams > 0 && granule > preSkip) samples += granule - preSkip;
    granule = -1;
  };
  while (at < b.length) {
    if (!tag(b, at, "OggS") || at + 27 > b.length) return null;
    const segments = b[at + 26];
    if (at + 27 + segments > b.length) return null;
    let bodyLength = 0;
    for (let i = 0; i < segments; i++) bodyLength += b[at + 27 + i];
    const body = at + 27 + segments;
    if (body + bodyLength > b.length) return null;
    if (b[at + 5] & 0x02) {
      closeStream();
      if (!tag(b, body, "OpusHead")) return null;
      preSkip = b[body + 10] + b[body + 11] * 256;
      streams += 1;
    } else if (streams === 0) return null;
    // The granule is 8 bytes little endian; -1 (all ones) means "no packet ends here".
    let value = 0;
    for (let i = 7; i >= 0; i--) value = value * 256 + b[at + 6 + i];
    if (value < 2 ** 53) granule = Math.max(granule, value);
    at = body + bodyLength;
  }
  closeStream();
  return streams === 0 ? null : samples / 48000;
}

// ── MP4 ─────────────────────────────────────────────────────────────────────

type Track = { scale: number; sound: boolean; samples: number; first: number; fragmentEnd: number; cursor: number };

/** The timescales of audio that mean something: 8 kHz telephone speech to 192 kHz. Anything else is a header that lies about the length. */
const SCALE_MIN = 8000;
const SCALE_MAX = 192000;

const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "mvex", "moof", "traf"]);

/**
 * The longest of: the movie header's duration (unless it is all ones, which means unknown), and for each sound track the
 * sum of its stts durations and the length of its fragments: from the first tfdt decode time to the end of the last
 * fragment (the tfdt or the end of the one before, plus the trun's sample durations, which may be left to the tfhd's or
 * the trex's default). Each in the timescale of the track's mdhd, which must be one of audio (null otherwise).
 */
function mp4Seconds(b: Uint8Array): number | null {
  let movie = 0;
  const tracks = new Map<number, Track>();
  /** The trex default duration by track id: the mvex may come before the trak. */
  const defaults = new Map<number, number>();
  let current: Track | null = null;

  function walk(from: number, to: number, parent: string): void {
    let at = from;
    let fragment = { id: 0, duration: -1, base: -1 };
    while (at + 8 <= to) {
      let size = uint(b, at, 4);
      const type = String.fromCharCode(...b.subarray(at + 4, at + 8));
      let body = at + 8;
      if (size === 1) {
        size = uint(b, at + 8, 8);
        body += 8;
      } else if (size === 0) size = to - at;
      if (size < body - at) return; // too small to hold its own header: the walk would not move forward
      const end = Math.min(at + size, to);
      if (type === "moov" || type === "moof") current = null;
      if (type === "trak") current = { scale: 0, sound: false, samples: 0, first: -1, fragmentEnd: 0, cursor: 0 };
      if (CONTAINERS.has(type)) walk(body, end, type);
      else if (type === "mvhd") {
        const v = uint(b, body, 1);
        const scale = uint(b, body + (v === 1 ? 20 : 12), 4);
        const size = v === 1 ? 8 : 4;
        const duration = uint(b, body + (v === 1 ? 24 : 16), size);
        if (scale > 0 && duration > 0 && duration < 256 ** size - 1) movie = duration / scale;
      } else if (type === "tkhd" && current) tracks.set(uint(b, body + (uint(b, body, 1) === 1 ? 20 : 12), 4), current);
      else if (type === "mdhd" && current) current.scale = uint(b, body + (uint(b, body, 1) === 1 ? 20 : 12), 4);
      else if (type === "hdlr" && current) current.sound = tag(b, body + 8, "soun");
      else if (type === "stts" && current) {
        const entries = Math.min(uint(b, body + 4, 4), Math.floor((end - body - 8) / 8));
        for (let i = 0; i < entries; i++) current.samples += uint(b, body + 8 + i * 8, 4) * uint(b, body + 12 + i * 8, 4);
      } else if (type === "trex") {
        defaults.set(uint(b, body + 4, 4), Math.max(0, uint(b, body + 12, 4)));
      } else if (parent === "traf") {
        const flags = uint(b, body, 4) % 2 ** 24;
        if (type === "tfhd") {
          fragment = { ...fragment, id: uint(b, body + 4, 4) };
          const pos = body + 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0);
          if (flags & 8) fragment.duration = uint(b, pos, 4);
        } else if (type === "tfdt") fragment.base = uint(b, body + 4, uint(b, body, 1) === 1 ? 8 : 4);
        else if (type === "trun") addRun(fragment, body, end, flags);
      }
      at = at + Math.max(size, 8);
    }
  }

  /** One trun: its samples' durations (or the default for each) go to the end of the track's fragments. */
  function addRun(fragment: { id: number; duration: number; base: number }, body: number, end: number, flags: number): void {
    const track = tracks.get(fragment.id);
    if (!track) return;
    const count = uint(b, body + 4, 4);
    let pos = body + 8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0);
    const stride = (flags & 0x100 ? 4 : 0) + (flags & 0x200 ? 4 : 0) + (flags & 0x400 ? 4 : 0) + (flags & 0x800 ? 4 : 0);
    let total = 0;
    if (flags & 0x100) {
      for (let i = 0; i < count && pos + stride <= end; i++, pos += stride) total += uint(b, pos, 4);
    } else total = Math.max(0, count) * (fragment.duration >= 0 ? fragment.duration : (defaults.get(fragment.id) ?? 0));
    if (track.first < 0) track.first = Math.max(fragment.base, 0);
    if (fragment.base >= 0) track.cursor = fragment.base;
    track.cursor += total;
    fragment.base = -1; // the next run of this fragment follows this one
    track.fragmentEnd = Math.max(track.fragmentEnd, track.cursor);
  }

  walk(0, b.length, "");
  let seconds = -1;
  for (const track of new Set(tracks.values())) {
    if (!track.sound) continue;
    if (track.scale < SCALE_MIN || track.scale > SCALE_MAX) return null;
    seconds = Math.max(seconds, track.samples / track.scale, Math.max(0, track.fragmentEnd - Math.max(track.first, 0)) / track.scale);
  }
  return seconds < 0 ? null : Math.max(seconds, movie);
}
