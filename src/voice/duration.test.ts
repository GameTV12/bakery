import { describe, expect, it } from "vitest";
import { voiceClip as fixture } from "../../tests/support/voice";
import { readClip } from "./duration";

/** Real ffmpeg files: the name, the container, and the length ffprobe gives (a MediaRecorder WebM has no Duration of its own). */
const FIXTURES = [
  ["3s-live.webm", "audio/webm", 3.0],
  ["31s-live.webm", "audio/webm", 31.0],
  ["3s.ogg", "audio/ogg", 3.0065],
  ["31s.ogg", "audio/ogg", 31.0065],
  ["3s.mp4", "audio/mp4", 3.0],
  ["31s.mp4", "audio/mp4", 31.0],
  ["3s-fragmented.mp4", "audio/mp4", 3.0232],
  ["31s-fragmented.mp4", "audio/mp4", 31.0232],
] as const;

describe("reading a clip", () => {
  it.each(FIXTURES)("tells the container and the length of %s from the data", (name, type, seconds) => {
    const clip = readClip(fixture(name));

    expect(clip?.type).toBe(type);
    expect(clip?.seconds).toBeCloseTo(seconds, 1);
  });

  it.each(FIXTURES)("never throws on %s cut at any length, and never makes it longer", (name, type, seconds) => {
    const bytes = fixture(name);
    const step = Math.max(1, Math.floor(bytes.length / 400));
    const lengths = [...new Set([...Array.from({ length: 64 }, (_, i) => i), ...Array.from({ length: Math.ceil(bytes.length / step) }, (_, i) => i * step)])];

    for (const length of lengths) {
      const clip = readClip(bytes.subarray(0, length));
      if (clip === null) continue;
      expect(clip.type).toBe(type);
      expect(clip.seconds).toBeLessThanOrEqual(seconds + 0.1);
    }
  });

  it("finds the length of a clip that grows with the data, not with a header: the 31 s file is longer than the 3 s one", () => {
    expect(readClip(fixture("31s-live.webm"))!.seconds).toBeGreaterThan(readClip(fixture("3s-live.webm"))!.seconds + 20);
  });

  it("gives null for a file that is none of the three containers, however it is named", () => {
    const text = new TextEncoder().encode("RIFF....WAVEfmt this is a wav file or a lie");
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    for (const bytes of [new Uint8Array(), new Uint8Array([0x1a]), text, png, new Uint8Array(1_000_000), crypto.getRandomValues(new Uint8Array(5000))]) {
      expect(readClip(bytes)).toBeNull();
    }
  });

  it("gives null for a container with no audio data: only the headers", () => {
    const webm = fixture("3s-live.webm");
    const cluster = webm.findIndex((_, i) => webm[i] === 0x1f && webm[i + 1] === 0x43 && webm[i + 2] === 0xb6 && webm[i + 3] === 0x75);
    expect(cluster).toBeGreaterThan(0);
    const ogg = fixture("3s.ogg");

    expect(readClip(webm.subarray(0, cluster))).toBeNull();
    expect(readClip(ogg.subarray(0, 0x1c))).toBeNull();
    expect(readClip(new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0, 0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31]))).toBeNull();
  });

  it("does not trust garbage after a good start: a header that claims a size beyond the file, a box of size 0 or 1, a loop of boxes", () => {
    const webm = fixture("3s-live.webm");
    const huge = webm.slice();
    huge.fill(0xff, 0x2c, 0x34); // the Segment's size and then some: everything unknown
    const mp4 = fixture("3s.mp4");
    const evil = mp4.slice();
    evil.set([0, 0, 0, 1], 0x1c); // the free box claims a 64-bit size that is not there
    const tiny = mp4.slice();
    tiny.set([0, 0, 0, 2], 0x1c); // a box of size 2 must not make the walk go back

    for (const bytes of [huge, evil, tiny, new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff])]) {
      const clip = readClip(bytes);
      expect(clip === null || Number.isFinite(clip.seconds)).toBe(true);
    }
  });


  describe("what it refuses to believe", () => {
    const index = (bytes: Uint8Array, pattern: number[], from = 0) => bytes.findIndex((_, i) => i >= from && pattern.every((byte, j) => bytes[i + j] === byte));
    const concat = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));

    it("gives null for a WebM whose TimecodeScale is not the 1 ms that MediaRecorder writes", () => {
      const webm = fixture("3s-live.webm");
      const scale = index(webm, [0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40]);
      expect(scale).toBeGreaterThan(0);
      const other = webm.slice();
      other.set([0x00, 0x03, 0xe8], scale + 4); // 1000 ns: the same blocks would be a thousandth as long

      expect(readClip(webm)).not.toBeNull();
      expect(readClip(other)).toBeNull();
    });

    it("gives null for a WebM with a laced block", () => {
      const webm = fixture("3s-live.webm");
      const block = index(webm, [0xa3], index(webm, [0x1f, 0x43, 0xb6, 0x75]) + 4);
      const laced = webm.slice();
      laced[block + 1 + 1 + 1 + 2] |= 0x02; // the flags byte: size (1 byte), track (1), time (2)

      expect(readClip(webm)).not.toBeNull();
      expect(readClip(laced)).toBeNull();
    });

    it("measures chained Ogg streams, but gives null for anything that is not a whole page up to the end", () => {
      const ogg = fixture("3s.ogg");

      expect(readClip(concat(ogg, ogg))?.seconds).toBeCloseTo(6.013, 1);
      expect(readClip(concat(ogg, new Uint8Array([0]))), "a byte after the last page").toBeNull();
      expect(readClip(concat(ogg, new TextEncoder().encode("junk"), ogg)), "junk between streams").toBeNull();
      expect(readClip(ogg.subarray(0, ogg.length - 1)), "a cut last page").toBeNull();
    });
  });

  describe("a fragmented MP4 whose samples have no durations of their own", () => {
    const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
    const box = (type: string, ...parts: number[][]): number[] => {
      const body = parts.flat();
      return [...u32(body.length + 8), ...text(type), ...body];
    };
    const header = (...parts: number[][]) => [...u32(0x1c), ...text("ftypiso5"), ...u32(0), ...text("iso5iso6mp41"), ...parts.flat()];
    const moov = (trexDuration: number, { scale = 44100, mvhd, mvexFirst = false }: { scale?: number; mvhd?: number[]; mvexFirst?: boolean } = {}) => {
      const trak = box(
        "trak",
        box("tkhd", u32(7), u32(0), u32(0), u32(1), new Array(68).fill(0)),
        box("mdia", box("mdhd", u32(0), u32(0), u32(0), u32(scale), u32(0), u32(0)), box("hdlr", u32(0), u32(0), text("soun"), new Array(13).fill(0))),
      );
      const mvex = box("mvex", box("trex", u32(0), u32(1), u32(1), u32(trexDuration), u32(0), u32(0)));
      return box("moov", box("mvhd", mvhd ?? [...u32(0), ...u32(0), ...u32(0), ...u32(1000), ...u32(0), ...new Array(80).fill(0)]), ...(mvexFirst ? [mvex, trak] : [trak, mvex]));
    };
    /** tfhd flags 0x8: its own default duration; 0: the trex's. trun flags 0: a count only. */
    const moof = (decodeTime: number, count: number, tfhdDuration?: number) =>
      box(
        "moof",
        box("mfhd", u32(0), u32(1)),
        box(
          "traf",
          box("tfhd", u32(tfhdDuration === undefined ? 0 : 8), u32(1), tfhdDuration === undefined ? [] : u32(tfhdDuration)),
          box("tfdt", u32(0), u32(decodeTime)),
          box("trun", u32(0), u32(count)),
        ),
      );

    it("adds up the count times the default of the trex, from the decode time of each fragment", () => {
      const bytes = new Uint8Array(header(moov(1024), moof(0, 43), moof(44032, 43)));

      const clip = readClip(bytes);

      expect(clip?.type).toBe("audio/mp4");
      expect(clip?.seconds).toBeCloseTo(88064 / 44100, 3);
    });

    it("prefers the default of the fragment's own tfhd", () => {
      const bytes = new Uint8Array(header(moov(1024), moof(0, 100, 441)));

      expect(readClip(bytes)?.seconds).toBeCloseTo(1, 3);
    });

    it("measures a fragment length from the first decode time: a clip cut out of the middle of a recording is as long as its samples", () => {
      const bytes = new Uint8Array(header(moov(1024), moof(4_410_000, 43), moof(4_454_032, 43)));

      expect(readClip(bytes)?.seconds).toBeCloseTo(88064 / 44100, 3);
    });

    it("takes the default of the trex also when the mvex comes before the trak", () => {
      const bytes = new Uint8Array(header(moov(1024, { mvexFirst: true }), moof(0, 43), moof(44032, 43)));

      expect(readClip(bytes)?.seconds).toBeCloseTo(88064 / 44100, 3);
    });

    it("gives null for a sound track whose timescale is outside 8,000 to 192,000 Hz, and accepts both ends", () => {
      for (const scale of [1, 1000, 7999, 192001, 1_000_000]) expect(readClip(new Uint8Array(header(moov(1024, { scale }), moof(0, 43)))), `scale ${scale}`).toBeNull();
      for (const scale of [8000, 192000]) expect(readClip(new Uint8Array(header(moov(1024, { scale }), moof(0, 43)))), `scale ${scale}`).not.toBeNull();
    });

    it("ignores a movie duration of all ones, in a version 0 header and in a version 1 header: it means unknown, not 13 years", () => {
      const v0 = [...u32(0), ...u32(0), ...u32(0), ...u32(1000), ...u32(0xffffffff), ...new Array(80).fill(0)];
      const v1 = [...u32(0x01000000), ...new Array(16).fill(0), ...u32(1000), ...new Array(8).fill(0xff), ...new Array(80).fill(0)];

      for (const mvhd of [v0, v1]) expect(readClip(new Uint8Array(header(moov(1024, { mvhd }), moof(0, 43))))?.seconds).toBeCloseTo((43 * 1024) / 44100, 3);
    });

    it("measures a clip that claims nothing in its header: the movie's own duration is 0", () => {
      const bytes = new Uint8Array(header(moov(1024), moof(0, 1500)));

      expect(readClip(bytes)!.seconds).toBeGreaterThan(30);
    });
  });
});
