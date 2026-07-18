import { describe, expect, it } from "vitest";
import { HttpError } from "../lib/json";
import { normalizeMimeType, validateUploadFile } from "../lib/media-policy";

describe("media upload policy", () => {
  it("accepts codec-qualified browser video recordings", () => {
    expect(validateUploadFile({
      mediaType: "VIDEO",
      fileName: "message.webm",
      mimeType: "video/webm;codecs=vp8,opus",
      sizeBytes: 1024
    })).toBe("video/webm");
  });

  it("accepts codec-qualified browser audio recordings", () => {
    expect(validateUploadFile({
      mediaType: "AUDIO",
      fileName: "message.webm",
      mimeType: "audio/webm;codecs=opus",
      sizeBytes: 1024
    })).toBe("audio/webm");
  });

  it("normalizes MP4 MIME values used by Safari", () => {
    expect(normalizeMimeType(" Video/MP4; codecs=avc1.42E01E,mp4a.40.2 ")).toBe("video/mp4");
  });

  it("accepts common browser aliases for MP3 and WAV files", () => {
    expect(validateUploadFile({ mediaType: "MUSIC", fileName: "song.mp3", mimeType: "audio/mp3", sizeBytes: 1024 })).toBe("audio/mpeg");
    expect(validateUploadFile({ mediaType: "MUSIC", fileName: "song.wav", mimeType: "audio/x-wav", sizeBytes: 1024 })).toBe("audio/wav");
  });

  it("still rejects unsupported media types with a client error", () => {
    expect(() => validateUploadFile({
      mediaType: "AUDIO",
      fileName: "message.ogg",
      mimeType: "audio/ogg;codecs=opus",
      sizeBytes: 1024
    })).toThrow(HttpError);

    try {
      validateUploadFile({ mediaType: "AUDIO", fileName: "message.ogg", mimeType: "audio/ogg", sizeBytes: 1024 });
    } catch (error) {
      expect(error).toMatchObject({ status: 422 });
    }
  });
});
