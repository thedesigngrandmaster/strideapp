const MAX_BYTES = 30 * 1024 * 1024;

function isPrivateHost(hostname) {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "0.0.0.0" || host === "::1" || host === "[::1]") return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
  const private172 = host.match(/^172\.(\d+)\./);
  if (private172 && Number(private172[1]) >= 16 && Number(private172[1]) <= 31) return true;
  if (/^169\.254\./.test(host)) return true;
  return false;
}

function sendError(res, status, message) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify({ error: message }));
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    sendError(res, 405, "Method not allowed");
    return;
  }

  const rawUrl = req.query?.url;
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    sendError(res, 400, "Missing url");
    return;
  }

  let target;
  try {
    target = new URL(rawUrl);
  } catch {
    sendError(res, 400, "Invalid url");
    return;
  }

  if (target.protocol !== "https:" && target.protocol !== "http:") {
    sendError(res, 400, "Only http and https links are supported");
    return;
  }
  if (isPrivateHost(target.hostname)) {
    sendError(res, 400, "Private network links are not allowed");
    return;
  }

  try {
    const response = await fetch(target, {
      redirect: "follow",
      headers: {
        Accept: "*/*",
        "User-Agent": "StrideApp/0.1 (+https://stride-tdg.vercel.app)",
      },
    });

    if (!response.ok) {
      sendError(res, response.status, `The source returned ${response.status}`);
      return;
    }

    const length = Number(response.headers.get("content-length") ?? 0);
    if (length > MAX_BYTES) {
      sendError(res, 413, "That file is larger than 30 MB");
      return;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > MAX_BYTES) {
      sendError(res, 413, "That file is larger than 30 MB");
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", response.headers.get("content-type") || "application/octet-stream");
    res.setHeader("Cache-Control", "no-store");
    const disposition = response.headers.get("content-disposition");
    if (disposition) res.setHeader("Content-Disposition", disposition);
    res.end(buffer);
  } catch (error) {
    sendError(res, 502, error instanceof Error ? error.message : "Could not fetch that link");
  }
}
