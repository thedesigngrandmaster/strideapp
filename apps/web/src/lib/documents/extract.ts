import { unzipSync } from "fflate";
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { api } from "@/lib/api/client";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
export const MAX_LINK_BYTES = 30 * 1024 * 1024;

const TEXT_EXTENSIONS = new Set(["txt", "md", "markdown", "csv", "tsv", "json", "xml", "log"]);
const SUPPORTED_EXTENSIONS = new Set([
  "pdf",
  "docx",
  "pptx",
  "xlsx",
  ...TEXT_EXTENSIONS,
  "html",
  "htm",
]);

export type SourceKind = "upload" | "link";

export interface ExtractedPage {
  page: number;
  heading: string;
  text: string;
}

export interface ExtractedSource {
  name: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  pages: ExtractedPage[];
  folder: string;
  tags: string[];
  sourceUrl?: string;
  sourceKind: SourceKind;
}

export class ExtractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractError";
  }
}

function extensionOf(name: string): string {
  const clean = name.split(/[?#]/)[0] ?? name;
  const match = clean.match(/\.([a-z0-9]+)$/i);
  return match ? match[1].toLowerCase() : "";
}

function titleFromName(name: string): string {
  const withoutQuery = name.split(/[?#]/)[0] ?? name;
  const base = withoutQuery.split("/").pop() ?? withoutQuery;
  return (
    base
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Untitled source"
  );
}

export function isSupportedFile(file: File): boolean {
  return SUPPORTED_EXTENSIONS.has(extensionOf(file.name));
}

export function supportedFileList(): string {
  return ".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.json,.html,.htm";
}

export function sourceLabel(name: string): string {
  const ext = extensionOf(name);
  if (!ext) return "Document";
  return ext === "htm" ? "HTML" : ext.toUpperCase();
}

function decode(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function cleanText(value: string): string {
  return value
    .replace(/\u0000/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function textToPages(text: string, fallbackTitle: string): ExtractedPage[] {
  const clean = cleanText(text);
  if (!clean) return [];

  const paragraphs = clean
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const pages: ExtractedPage[] = [];
  let buffer: string[] = [];
  let length = 0;

  const flush = () => {
    if (buffer.length === 0) return;
    const body = buffer.join("\n\n").trim();
    if (!body) return;
    const firstLine = body.split("\n")[0]?.trim() ?? fallbackTitle;
    pages.push({
      page: pages.length + 1,
      heading: firstLine.length > 4 ? firstLine.slice(0, 120) : fallbackTitle,
      text: body,
    });
    buffer = [];
    length = 0;
  };

  for (const paragraph of paragraphs) {
    if (length > 0 && length + paragraph.length > 1900) flush();
    buffer.push(paragraph);
    length += paragraph.length + 2;
  }
  flush();

  if (pages.length === 0) {
    pages.push({ page: 1, heading: fallbackTitle, text: clean });
  }
  return pages;
}

function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,style,noscript,svg,nav,footer").forEach((node) => node.remove());
  const blocks = Array.from(
    doc.querySelectorAll("h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,th"),
  )
    .map((node) => node.textContent?.replace(/\s+/g, " ").trim() ?? "")
    .filter((line) => line.length > 0);
  if (blocks.length > 0) return blocks.join("\n\n");
  return doc.body?.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

function xmlText(xml: string, tag: string): string[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  return Array.from(doc.getElementsByTagName(tag))
    .map((node) => node.textContent?.trim() ?? "")
    .filter((value) => value.length > 0);
}

async function extractPdf(bytes: Uint8Array, title: string): Promise<ExtractedPage[]> {
  const loadingTask = getDocument({ data: new Uint8Array(bytes) });
  const document = await loadingTask.promise;
  const pages: ExtractedPage[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str;
        text += item.hasEOL ? "\n" : " ";
      }
      const clean = cleanText(text);
      if (!clean) continue;
      const firstLine = clean.split("\n")[0]?.trim() ?? "";
      pages.push({
        page: pageNumber,
        heading: firstLine.length > 4 ? firstLine.slice(0, 120) : `${title} · page ${pageNumber}`,
        text: clean,
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  if (pages.length === 0) {
    throw new ExtractError(
      "This PDF has no selectable text. It may be scanned; upload a text-based PDF or a link to a text version.",
    );
  }
  return pages;
}

function extractDocx(bytes: Uint8Array, title: string): ExtractedPage[] {
  const archive = unzipSync(bytes);
  const documentXml = archive["word/document.xml"];
  if (!documentXml) throw new ExtractError("This DOCX file does not contain readable text.");

  const doc = new DOMParser().parseFromString(decode(documentXml), "application/xml");
  const paragraphs = Array.from(doc.getElementsByTagName("w:p"))
    .map((paragraph) => {
      const texts = Array.from(paragraph.getElementsByTagName("w:t"))
        .map((node) => node.textContent ?? "")
        .join("");
      return texts.replace(/\s+/g, " ").trim();
    })
    .filter(Boolean);

  return textToPages(paragraphs.join("\n\n"), title);
}

function extractPptx(bytes: Uint8Array, title: string): ExtractedPage[] {
  const archive = unzipSync(bytes);
  const slideNames = Object.keys(archive)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const left = Number(a.match(/slide(\d+)/)?.[1] ?? 0);
      const right = Number(b.match(/slide(\d+)/)?.[1] ?? 0);
      return left - right;
    });

  const pages = slideNames
    .map((name, index) => {
      const xml = decode(archive[name]);
      const lines = xmlText(xml, "a:t");
      const text = lines.join("\n").trim();
      if (!text) return null;
      return {
        page: index + 1,
        heading: lines[0]?.slice(0, 120) || `${title} · slide ${index + 1}`,
        text,
      } satisfies ExtractedPage;
    })
    .filter((page): page is ExtractedPage => Boolean(page));

  if (pages.length === 0) throw new ExtractError("This PPTX file does not contain readable text.");
  return pages.map((page, index) => ({ ...page, page: index + 1 }));
}

function extractXlsx(bytes: Uint8Array, title: string): ExtractedPage[] {
  const archive = unzipSync(bytes);
  const sharedXml = archive["xl/sharedStrings.xml"];
  const shared = sharedXml ? xmlText(decode(sharedXml), "t") : [];
  const sheetNames = Object.keys(archive)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort();

  const lines: string[] = [];
  for (const sheetName of sheetNames) {
    const xml = decode(archive[sheetName]);
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const rows = Array.from(doc.getElementsByTagName("row"));
    for (const row of rows) {
      const cells = Array.from(row.getElementsByTagName("c"))
        .map((cell) => {
          const value = Array.from(cell.getElementsByTagName("v"))[0]?.textContent ?? "";
          if (cell.getAttribute("t") === "s") return shared[Number(value)] ?? value;
          return value;
        })
        .filter(Boolean);
      if (cells.length > 0) lines.push(cells.join(" · "));
    }
  }

  if (lines.length === 0) throw new ExtractError("This spreadsheet does not contain readable text.");
  return textToPages(lines.join("\n\n"), title);
}

function extractText(bytes: Uint8Array, name: string, title: string): ExtractedPage[] {
  const raw = decode(bytes);
  const ext = extensionOf(name);
  const text = ext === "html" || ext === "htm" ? htmlToText(raw) : raw;
  return textToPages(text, title);
}

async function extractBytes(
  bytes: Uint8Array,
  name: string,
  mimeType: string,
  sourceKind: SourceKind,
  sourceUrl?: string,
): Promise<ExtractedSource> {
  const ext = extensionOf(name);
  const normalizedMime = mimeType.toLowerCase();
  const title = titleFromName(name);
  let pages: ExtractedPage[] = [];

  if (ext === "pdf" || normalizedMime.includes("pdf")) {
    pages = await extractPdf(bytes, title);
  } else if (ext === "docx" || normalizedMime.includes("wordprocessingml")) {
    pages = extractDocx(bytes, title);
  } else if (ext === "pptx" || normalizedMime.includes("presentationml")) {
    pages = extractPptx(bytes, title);
  } else if (ext === "xlsx" || normalizedMime.includes("spreadsheetml")) {
    pages = extractXlsx(bytes, title);
  } else if (SUPPORTED_EXTENSIONS.has(ext) || normalizedMime.startsWith("text/")) {
    pages = extractText(bytes, name, title);
  } else {
    throw new ExtractError(
      `StrideApp cannot read .${ext || "this file type"} yet. Upload PDF, DOCX, PPTX, XLSX, TXT, Markdown, CSV, JSON, or HTML.`,
    );
  }

  if (pages.length === 0) {
    throw new ExtractError("No readable text was found in this source.");
  }

  return {
    name,
    mimeType: mimeType || `application/${ext || "octet-stream"}`,
    sizeBytes: bytes.byteLength,
    pageCount: pages.length,
    pages,
    folder: sourceKind === "link" ? "Linked sources" : "Uploads",
    tags: [sourceLabel(name)],
    sourceUrl,
    sourceKind,
  };
}

export async function extractFile(file: File): Promise<ExtractedSource> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ExtractError(
      "This file is larger than 3 MB. Paste a share link instead, or upload a smaller excerpt.",
    );
  }
  if (!isSupportedFile(file)) {
    throw new ExtractError(
      "StrideApp supports PDF, DOCX, PPTX, XLSX, TXT, Markdown, CSV, JSON, and HTML files.",
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  return extractBytes(bytes, file.name, file.type, "upload");
}

export function normalizeSourceUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new ExtractError("Paste a complete link that starts with https://.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ExtractError("Only http and https links are supported.");
  }

  const host = url.hostname.toLowerCase();

  if (host === "docs.google.com") {
    const match = url.pathname.match(/\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
    if (match) {
      const [, kind, id] = match;
      const format = kind === "spreadsheets" ? "csv" : "txt";
      return `https://docs.google.com/${kind}/d/${id}/export?format=${format}`;
    }
  }

  if (host === "drive.google.com") {
    const fileMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const openId = url.searchParams.get("id");
    const id = fileMatch?.[1] ?? openId;
    if (id) {
      return `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
    }
    const folderMatch = url.pathname.match(/\/drive\/folders\/([a-zA-Z0-9_-]+)/);
    if (folderMatch) {
      throw new ExtractError(
        "That is a Drive folder link. Paste a link to one file instead. Folder sync needs a Google connection.",
      );
    }
  }

  if (host.endsWith("dropbox.com")) {
    url.searchParams.set("dl", "1");
    return url.toString();
  }

  return url.toString();
}

interface FetchedSource {
  bytes: Uint8Array;
  name: string;
  mimeType: string;
}

function filenameFromResponse(url: string, disposition: string | null): string {
  if (disposition) {
    const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    if (encoded) {
      try {
        return decodeURIComponent(encoded);
      } catch {
        // Fall through to the URL name.
      }
    }
    const simple = disposition.match(/filename="?([^";]+)"?/i)?.[1];
    if (simple) return simple;
  }

  try {
    const parsed = new URL(url);
    const last = parsed.pathname.split("/").filter(Boolean).pop();
    if (last) return decodeURIComponent(last);
  } catch {
    // Use a stable fallback.
  }
  return "Linked source";
}

async function responseToSource(response: Response, url: string): Promise<FetchedSource> {
  if (!response.ok) {
    throw new ExtractError(`The link returned ${response.status}. Check that it is public and try again.`);
  }
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_LINK_BYTES) {
    throw new ExtractError("That link is larger than 30 MB. Try a smaller file or a public PDF.");
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_LINK_BYTES) {
    throw new ExtractError("That link is larger than 30 MB. Try a smaller file or a public PDF.");
  }
  return {
    bytes: new Uint8Array(buffer),
    name: filenameFromResponse(url, response.headers.get("content-disposition")),
    mimeType: response.headers.get("content-type") ?? "",
  };
}

async function fetchThroughProxy(url: string): Promise<FetchedSource> {
  const response = await fetch(`/api/fetch-url?url=${encodeURIComponent(url)}`, {
    headers: { Accept: "*/*" },
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/html")) {
    throw new ExtractError("The link reader is not available on this host.");
  }
  return responseToSource(response, url);
}

async function fetchThroughApi(url: string): Promise<FetchedSource> {
  try {
    const response = await api.fetchLink(url);
    return await responseToSource(response, url);
  } catch (error) {
    if (error instanceof ExtractError) throw error;
    throw new ExtractError(
      error instanceof Error ? error.message : "The StrideApp API could not fetch that link.",
    );
  }
}

async function fetchDirect(url: string): Promise<FetchedSource> {
  const response = await fetch(url, { redirect: "follow", mode: "cors" });
  return responseToSource(response, url);
}

export async function extractLink(input: string): Promise<ExtractedSource> {
  const url = normalizeSourceUrl(input);
  let fetched: FetchedSource | null = null;
  const errors: unknown[] = [];

  // The dev middleware is fastest locally. In production the API link reader
  // handles hosts such as Google Drive that do not send CORS headers.
  for (const attempt of [fetchThroughProxy, fetchThroughApi, fetchDirect]) {
    try {
      fetched = await attempt(url);
      break;
    } catch (error) {
      errors.push(error);
    }
  }

  if (!fetched) {
    const extractErrors = errors.filter((error): error is ExtractError => error instanceof ExtractError);
    const useful = extractErrors.find(
      (error) => error.message !== "The link reader is not available on this host.",
    );
    throw new ExtractError(
      useful?.message ??
        extractErrors[0]?.message ??
        "StrideApp could not download that link. Make sure the file is public, or upload it directly.",
    );
  }

  const contentType = fetched.mimeType.toLowerCase();
  if (contentType.includes("text/html") && !/\.(html?|txt)$/i.test(fetched.name)) {
    throw new ExtractError(
      "That link opened a web page instead of a file. Use a direct file link or a public Google Drive file link.",
    );
  }

  return extractBytes(fetched.bytes, fetched.name, fetched.mimeType, "link", input.trim());
}
