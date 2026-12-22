import { describe, expect, it } from "vitest";
import { formatDkimTxt, generateDkimKeyPair, pemFromDer, quoteTxtValue } from "./dkim-keygen";
import { parseDkimRecord } from "./dkim-records";
import { joinTxtStrings } from "./doh";

/* Fixture: a 2048-bit RSA SubjectPublicKeyInfo with the usual 65537 exponent,
   the encoding `p=` records carry. 392 base64 chars, 294 DER bytes. */
const FIXTURE_P =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAz8f91spnsxQjAfgNCZ24/ozuuTICvd+x2i0B6wjd94KYDu1Vlpve0YNlB/qHSYer2UaRrn2PjXvcLZ9qiErv0GMjAA8+0Q7+Vrz2JSYPGl4fNIPkaI0w0Z5Fe69gIiIz8UpdU2vfjXm/6pX1wn4wTbecWvDa8YJjFMuvoySSEXzCz+GF93/nTf9kJ6aoF0NgLziPqAuZP/C3i3yl6mUIg50MHhNCVArupI0x9pTg0mv/HwmM5siz/vhGGESVUYbuAHyS7e45glYdPGO0KiFbJ/OFbAjs299z8tgjq1Ua/4i+wa7rcnhok2pyJYJF582B5tjs8HsPix04LXHkGv9V0wIDAQAB";

describe("formatDkimTxt", () => {
  it("builds the record name and TXT value", () => {
    expect(formatDkimTxt("default", "Example.com", FIXTURE_P)).toEqual({
      name: "default._domainkey.example.com",
      txt: `v=DKIM1; k=rsa; p=${FIXTURE_P}`,
    });
  });

  it("strips whitespace from the public key and a trailing dot from the domain", () => {
    const { txt, name } = formatDkimTxt("s1", "example.com.", FIXTURE_P.slice(0, 100) + "\n" + FIXTURE_P.slice(100));
    expect(name).toBe("s1._domainkey.example.com");
    expect(txt).toBe(`v=DKIM1; k=rsa; p=${FIXTURE_P}`);
  });

  it("rejects selectors with dots (would escape the _domainkey zone)", () => {
    expect(() => formatDkimTxt("evil.com", "example.com", FIXTURE_P)).toThrow(/Invalid selector/);
  });

  it("rejects domains without a dot", () => {
    expect(() => formatDkimTxt("default", "localhost", FIXTURE_P)).toThrow(/Invalid domain/);
  });

  it("rejects non-Base64 public keys", () => {
    expect(() => formatDkimTxt("default", "example.com", "not base64 !!!")).toThrow(/Invalid public key/);
  });

  it("produces a record the /dns/ parser reads back as a 2048-bit key", () => {
    const { txt } = formatDkimTxt("default", "example.com", FIXTURE_P);
    const parsed = parseDkimRecord(txt);
    expect(parsed.error).toBeNull();
    expect(parsed.keyType).toBe("rsa");
    expect(parsed.publicKeyBytes).toBe(294);
    expect(parsed.keyBits).toBe(2048);
  });
});

describe("quoteTxtValue", () => {
  it("quotes the whole record, not just the key, in strings of at most 255", () => {
    const { txt } = formatDkimTxt("default", "example.com", FIXTURE_P);
    const out = quoteTxtValue(txt);
    expect(out.startsWith('"v=DKIM1; k=rsa; p=')).toBe(true);
    const chunks = out.match(/"[^"]*"/g)!;
    expect(chunks.map((c) => c.length - 2)).toEqual([255, txt.length - 255]);
    // What a resolver hands back is the record again.
    expect(joinTxtStrings(out)).toBe(txt);
  });

  it("splits at the 255 boundary", () => {
    expect(quoteTxtValue("A".repeat(255))).toBe(`"${"A".repeat(255)}"`);
    expect(quoteTxtValue("A".repeat(256))).toBe(`"${"A".repeat(255)}" "A"`);
  });
});

describe("generateDkimKeyPair", () => {
  it("makes a 2048-bit key with exponent 65537 that the record parser reads back", async () => {
    const { publicBase64, privatePem } = await generateDkimKeyPair(2048);
    const spki = Uint8Array.from(atob(publicBase64), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("spki", spki, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["verify"]);
    expect((await crypto.subtle.exportKey("jwk", key)).e).toBe("AQAB");
    expect(parseDkimRecord(formatDkimTxt("s1", "example.com", publicBase64).txt).keyBits).toBe(2048);
    expect(privatePem).toMatch(/^-----BEGIN PRIVATE KEY-----/);
  });
});

describe("pemFromDer", () => {
  it("wraps DER bytes in a 64-char-lined PEM block", () => {
    const der = new ArrayBuffer(130);
    const bytes = new Uint8Array(der);
    for (let i = 0; i < 130; i++) bytes[i] = i % 256;
    const pem = pemFromDer(der, "PRIVATE KEY");
    const lines = pem.split("\n");
    expect(lines[0]).toBe("-----BEGIN PRIVATE KEY-----");
    expect(lines[lines.length - 2]).toBe("-----END PRIVATE KEY-----");
    const body = lines.slice(1, -2);
    // 130 bytes → 176 base64 chars → 64 + 64 + 48
    expect(body.map((l) => l.length)).toEqual([64, 64, 48]);
    // Round-trip: decode the PEM body back to the original bytes.
    const decoded = Uint8Array.from(atob(body.join("")), (c) => c.charCodeAt(0));
    expect(Array.from(decoded)).toEqual(Array.from(bytes));
  });
});
