import { HttpError } from "./http.js";

const MAX_LINK_BYTES = 4_000_000;

function isPrivateHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "0.0.0.0" || host === "::1" || host === "[::1]") return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
  const private172 = host.match(/^172\.(\d+)\./);
  if (private172 && Number(private172[1]) >= 16 && Number(private172[1]) <= 31) return true;
  return /^169\.254\./.test(host);
}

export async function fetchPublicLink(rawUrl) {
  let target;
  try {
    target = new URL(rawUrl);
  } catch {
    throw new HttpError(400, "Invalid url.", "invalid_url");
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") {
    throw new HttpError(400, "Only http and https links are supported.", "invalid_url");
  }
  if (isPrivateHost(target.hostname)) {
    throw new HttpError(400, "Private network links are not allowed.", "private_url");
  }

  let response;
  try {
    response = await fetch(target, {
      redirect: "follow",
      headers: {
        Accept: "*/*",
        "User-Agent": "StrideApp/0.3 (+https://stride-tdg.vercel.app)",
      },
      signal: AbortSignal.timeout(45000),
    });
  } catch (error) {
    throw new HttpError(
      502,
      error instanceof Error ? error.message : "Could not fetch that link.",
      "link_fetch",
    );
  }

  if (!response.ok) {
    throw new HttpError(response.status, `The source returned ${response.status}.`, "link_fetch");
  }
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_LINK_BYTES) {
    throw new HttpError(413, "That link is larger than 4 MB.", "too_large");
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_LINK_BYTES) {
    throw new HttpError(413, "That link is larger than 4 MB.", "too_large");
  }

  return {
    bytes,
    contentType: response.headers.get("content-type") || "application/octet-stream",
    contentDisposition: response.headers.get("content-disposition") || "",
  };
}
