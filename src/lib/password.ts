import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// OWASP-recommended scrypt settings.
const N = 2 ** 15, r = 8, p = 3;
const derive = (password: string, salt: Buffer, n = N, rr = r, pp = p) =>
  new Promise<Buffer>((ok, fail) =>
    scrypt(password.normalize("NFKC"), salt, 32, { N: n, r: rr, p: pp, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? fail(e) : ok(k))),
  );

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${(await derive(password, salt)).toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [, n, rr, pp, salt, key] = stored.split("$");
  const want = Buffer.from(key, "base64");
  return timingSafeEqual(await derive(password, Buffer.from(salt, "base64"), +n, +rr, +pp), want);
}
