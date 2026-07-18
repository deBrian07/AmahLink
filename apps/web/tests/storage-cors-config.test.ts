import { describe, expect, it } from "vitest";
import { storageCorsOrigins } from "../lib/storage-cors-config";

describe("storage CORS origins", () => {
  it("normalizes the deployed app URL and keeps local development available", () => {
    expect(storageCorsOrigins("https://amahlink.example.com/path/")).toEqual([
      "https://amahlink.example.com",
      "http://localhost:3000",
      "http://127.0.0.1:3000"
    ]);
  });

  it("accepts custom domains without duplicates or invalid protocols", () => {
    expect(storageCorsOrigins(
      "https://amahlink.example.com",
      "https://family.example.com/, ftp://invalid.example.com, https://amahlink.example.com"
    )).toEqual([
      "https://amahlink.example.com",
      "https://family.example.com",
      "http://localhost:3000",
      "http://127.0.0.1:3000"
    ]);
  });
});
