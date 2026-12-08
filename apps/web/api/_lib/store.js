import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { BlobNotFoundError, del, get, head, put } from "@vercel/blob";
import { authSecret, HttpError, normalizeEmail, validEmail } from "./http.js";

const ACCOUNT_PREFIX = "accounts";
const SNAPSHOT_PREFIX = "snapshots";

function accountId(email) {
  return createHash("sha256").update(normalizeEmail(email)).digest("hex").slice(0, 32);
}

function accountPath(id) {
  return `${ACCOUNT_PREFIX}/${id}.json`;
}

export function snapshotPath(account) {
  return `${SNAPSHOT_PREFIX}/${account.id}.json`;
}

function encryptionKey() {
  return createHash("sha256").update(authSecret()).digest();
}

export function encryptSecret(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(Buffer.from(value, "utf8")), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload) {
  const parts = String(payload || "").split(".");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new HttpError(401, "Google Drive access is not readable. Reconnect Google Drive.");
  }
  try {
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const encrypted = Buffer.from(parts[3], "base64url");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    throw new HttpError(401, "Google Drive access expired. Reconnect Google Drive.");
  }
}

async function readBlob(path) {
  const result = await get(path, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) return null;
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}

async function writeBlob(path, value, contentType = "application/json", overwrite = true) {
  return put(path, value, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: overwrite,
    contentType,
    cacheControlMaxAge: 60,
  });
}

async function readAccountFile(path) {
  const buffer = await readBlob(path);
  if (!buffer) return null;
  try {
    return JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new HttpError(500, "The account record could not be read.", "corrupt_account");
  }
}

export async function getAccountByEmail(email) {
  return readAccountFile(accountPath(accountId(email)));
}

export async function getAccountById(id) {
  if (!/^[a-f0-9]{32}$/.test(String(id || ""))) return null;
  return readAccountFile(accountPath(id));
}

export async function saveAccount(account) {
  const next = { ...account, updatedAt: new Date().toISOString() };
  await writeBlob(accountPath(next.id), JSON.stringify(next), "application/json", true);
  return next;
}

function passwordRecord(password, salt = randomBytes(16).toString("hex")) {
  const hash = scryptSync(password, salt, 64).toString("hex");
  return { passwordSalt: salt, passwordHash: hash };
}

export function verifyPassword(account, password) {
  if (!account?.passwordHash || !account?.passwordSalt) return false;
  try {
    const expected = Buffer.from(account.passwordHash, "hex");
    const actual = scryptSync(password, account.passwordSalt, 64);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export async function createPasswordAccount(email, name, password) {
  const normalized = normalizeEmail(email);
  if (!validEmail(normalized)) {
    throw new HttpError(400, "Enter a valid email address.", "invalid_email");
  }
  if (String(password || "").length < 8) {
    throw new HttpError(400, "Use at least 8 characters for your password.", "weak_password");
  }

  const existing = await getAccountByEmail(normalized);
  if (existing) {
    throw new HttpError(
      409,
      "An account with that email already exists. Sign in instead.",
      "email_taken",
    );
  }

  const id = accountId(normalized);
  const now = new Date().toISOString();
  const account = {
    id,
    email: normalized,
    name: String(name || "").trim() || normalized.split("@")[0],
    ...passwordRecord(password),
    provider: "password",
    createdAt: now,
    updatedAt: now,
  };

  try {
    await writeBlob(accountPath(id), JSON.stringify(account), "application/json", false);
  } catch (error) {
    if (String(error?.name || "").includes("Precondition")) {
      throw new HttpError(
        409,
        "An account with that email already exists. Sign in instead.",
        "email_taken",
      );
    }
    throw error;
  }
  return account;
}

export async function upsertGoogleAccount({ email, name, picture, subject }) {
  const normalized = normalizeEmail(email);
  if (!validEmail(normalized)) {
    throw new HttpError(400, "Google did not return a valid email address.", "invalid_email");
  }

  const existing = await getAccountByEmail(normalized);
  const now = new Date().toISOString();
  const account = existing
    ? {
        ...existing,
        name: String(name || existing.name || "").trim() || existing.name,
        picture: picture || existing.picture,
        googleSub: subject || existing.googleSub,
        provider: existing.passwordHash ? "password+google" : "google",
        updatedAt: now,
      }
    : {
        id: accountId(normalized),
        email: normalized,
        name: String(name || "").trim() || normalized.split("@")[0],
        ...(picture ? { picture } : {}),
        googleSub: subject || undefined,
        provider: "google",
        createdAt: now,
        updatedAt: now,
      };
  return saveAccount(account);
}

export function driveConnected(account) {
  return Boolean(account?.driveToken);
}

export function readDriveToken(account) {
  if (!account?.driveToken) return null;
  try {
    return JSON.parse(decryptSecret(account.driveToken));
  } catch {
    return null;
  }
}

export async function saveDriveToken(account, token) {
  const next = {
    ...account,
    driveToken: encryptSecret(
      JSON.stringify({
        accessToken: token.accessToken,
        refreshToken: token.refreshToken || "",
        expiresAt: token.expiresAt || 0,
        scope: token.scope || "",
        tokenType: token.tokenType || "Bearer",
      }),
    ),
  };
  return saveAccount(next);
}

export async function disconnectDrive(account) {
  const next = { ...account };
  delete next.driveToken;
  return saveAccount(next);
}

export async function getSnapshotMeta(account) {
  try {
    const blob = await head(snapshotPath(account));
    return {
      exists: true,
      updatedAt: blob.uploadedAt.toISOString(),
      bytes: blob.size,
    };
  } catch (error) {
    if (error instanceof BlobNotFoundError || error?.name === "BlobNotFoundError") {
      return { exists: false, bytes: 0 };
    }
    throw error;
  }
}

export async function readSnapshot(account) {
  return readBlob(snapshotPath(account));
}

export async function saveSnapshot(account, payload) {
  await writeBlob(snapshotPath(account), payload, "application/json", true);
  return {
    exists: true,
    updatedAt: new Date().toISOString(),
    bytes: payload.length,
  };
}

export async function deleteSnapshot(account) {
  await del(snapshotPath(account));
}
