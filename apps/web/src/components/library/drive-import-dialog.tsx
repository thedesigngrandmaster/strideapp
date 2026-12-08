import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Info,
  LinkIcon,
  Loader2,
  Search,
  ShieldCheck,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { api, ApiError } from "@/lib/api/client";
import { signInWithCloud } from "@/lib/auth";
import {
  clearDriveConnection,
  connectGoogleDrive,
  connectGoogleIdentity,
  driveFileLabel,
  driveFolderUrl,
  downloadDriveFile,
  getStoredDriveToken,
  isGoogleDriveConfigured,
  isSupportedDriveFile,
  parseGoogleDriveLink,
  prepareGoogleDrive,
  resolveDriveInput,
  type DriveFile,
} from "@/lib/drive/google-drive";
import type { BackendState } from "@/lib/hooks/use-backend";
import {
  findCachedDriveDocument,
  importDriveDocument,
} from "@/lib/study/import";
import { cn, formatBytes, pluralize } from "@/lib/utils";

type DriveMode = "backend" | "browser";

interface ImportProgress {
  current: number;
  total: number;
  label: string;
}

export function DriveImportDialog({
  open,
  onOpenChange,
  backend,
  lastFolderId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  backend: BackendState & {
    refresh: () => Promise<void>;
  };
  lastFolderId?: string;
}) {
  const [folderUrl, setFolderUrl] = useState("");
  const [folderName, setFolderName] = useState<string | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loadingFolder, setLoadingFolder] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [browserToken, setBrowserToken] = useState(getStoredDriveToken);
  const [connecting, setConnecting] = useState(false);

  const backendReady = backend.reachable;
  const backendConfigured = backend.config?.googleDrive.configured ?? backendReady;
  const browserReady = isGoogleDriveConfigured();
  const mode: DriveMode | null = backendReady && backendConfigured
    ? "backend"
    : browserReady
      ? "browser"
      : null;
  const connected = mode === "backend"
    ? backend.connected
    : Boolean(browserToken);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setImporting(false);
    setProgress(null);
    setSelected(new Set());
    setFolderName(null);
    setFiles([]);
    const initial = lastFolderId ? driveFolderUrl(lastFolderId) : "";
    setFolderUrl((current) => current || initial);
    if (mode === "browser" && !browserToken) {
      setBrowserToken(getStoredDriveToken());
    }
  }, [open, lastFolderId, mode, browserToken]);

  useEffect(() => {
    if (open && isGoogleDriveConfigured()) {
      void prepareGoogleDrive().catch(() => {});
    }
  }, [open]);

  const supportedFiles = useMemo(
    () => files.filter(isSupportedDriveFile),
    [files],
  );

  const selectedFiles = useMemo(
    () => supportedFiles.filter((file) => selected.has(file.id)),
    [selected, supportedFiles],
  );

  const loadFolder = useCallback(
    async (rawInput: string) => {
      setError(null);
      const input = rawInput.trim();
      if (!input) {
        setError("Paste a Google Drive folder link first.");
        return;
      }
      const parsed = parseGoogleDriveLink(input);
      if (!parsed) {
        setError("That does not look like a Google Drive folder or file link.");
        return;
      }
      setLoadingFolder(true);
      setFiles([]);
      setSelected(new Set());
      try {
        if (mode === "backend") {
          if (!backend.connected) {
            setError("Connect Google Drive before browsing folders.");
            return;
          }
          if (parsed.kind === "folder") {
            const [list, folder] = await Promise.all([
              api.driveList(backend.base, parsed.id),
              api.driveFile(backend.base, parsed.id).catch(() => null),
            ]);
            setFiles(list.files);
            setFolderName(folder?.name ?? null);
          } else {
            const file = await api.driveFile(backend.base, parsed.id);
            if (file.mimeType === "application/vnd.google-apps.folder") {
              const list = await api.driveList(backend.base, file.id);
              setFiles(list.files);
              setFolderName(file.name);
            } else {
              setFiles([file]);
              setFolderName(null);
            }
          }
        } else {
          const token = browserToken ?? (await connectGoogleDrive());
          if (!browserToken) setBrowserToken(token);
          const resolution = await resolveDriveInput(input, token.accessToken);
          setFiles(resolution.files);
          setFolderName(resolution.folderName ?? null);
        }
      } catch (loadError) {
        if (loadError instanceof ApiError && loadError.status === 401) {
          setError("Your Google Drive session expired. Reconnect and try again.");
        } else {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not read that Drive folder.",
          );
        }
      } finally {
        setLoadingFolder(false);
      }
    },
    [backend.base, backend.connected, browserToken, mode],
  );

  const connect = async () => {
    setError(null);
    if (mode === "backend") {
      setConnecting(true);
      try {
        const token = await connectGoogleIdentity();
        const status = await api.googleToken(backend.base, {
          access_token: token.accessToken,
          expires_in: token.expiresIn,
          scope: token.scope,
          token_type: "Bearer",
          mode: backend.signedIn ? "connect" : "signin",
        });
        if (!status.user?.email) {
          throw new Error("Stride Cloud did not return the Google account.");
        }
        await signInWithCloud({
          email: status.user.email,
          name: status.user.name,
          backendUrl: backend.base,
        });
        await backend.refresh();
        toast("Google Drive connected", {
          description: "Read-only access is ready for this Stride Cloud account.",
        });
      } catch (connectError) {
        setError(
          connectError instanceof Error
            ? connectError.message
            : "Google Drive permission was not granted.",
        );
      } finally {
        setConnecting(false);
      }
      return;
    }
    if (mode === "browser") {
      setConnecting(true);
      try {
        const token = await connectGoogleDrive();
        setBrowserToken(token);
        toast("Google Drive connected", {
          description: "Read-only access is kept for this browser session.",
        });
      } catch (connectError) {
        setError(
          connectError instanceof Error
            ? connectError.message
            : "Google Drive permission was not granted.",
        );
      } finally {
        setConnecting(false);
      }
      return;
    }
    setError(
      "Google Drive is not configured yet. Add a Google OAuth client and set GOOGLE_CLIENT_ID on the API, or VITE_GOOGLE_CLIENT_ID for the browser fallback.",
    );
  };

  const toggleFile = (fileId: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Set(supportedFiles.map((file) => file.id)));
  };

  const importSelected = async () => {
    if (selectedFiles.length === 0) {
      setError("Select at least one supported document to import.");
      return;
    }
    setImporting(true);
    setError(null);
    let imported = 0;
    let cached = 0;
    const failures: string[] = [];

    for (const [index, file] of selectedFiles.entries()) {
      setProgress({
        current: index + 1,
        total: selectedFiles.length,
        label: file.name,
      });
      try {
        const cachedDocument = await findCachedDriveDocument(
          file.id,
          file.modifiedTime,
        );
        if (cachedDocument) {
          cached += 1;
          continue;
        }

        if (mode === "backend") {
          const download = await api.driveContent(backend.base, file.id);
          await importDriveDocument({
            file,
            blob: download.blob,
            filename: download.filename,
            mimeType: download.mimeType,
            folderName: folderName ?? "Google Drive",
          });
        } else {
          if (!browserToken) {
            throw new Error("Reconnect Google Drive to continue.");
          }
          const download = await downloadDriveFile(file, browserToken.accessToken);
          await importDriveDocument({
            file,
            blob: download.file,
            filename: download.name,
            mimeType: download.mimeType,
            folderName: folderName ?? "Google Drive",
          });
        }
        imported += 1;
      } catch (importError) {
        failures.push(
          `${file.name}: ${
            importError instanceof Error ? importError.message : "could not be indexed"
          }`,
        );
      }
    }

    setImporting(false);
    setProgress(null);

    if (imported > 0 || cached > 0) {
      const parts = [
        imported > 0 ? `${pluralize(imported, "document")} indexed` : null,
        cached > 0 ? `${cached} already cached` : null,
      ].filter(Boolean);
      toast("Google Drive import complete", {
        description: parts.join(" · "),
      });
    }

    if (failures.length > 0) {
      setError(failures.slice(0, 4).join("\n"));
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !importing && onOpenChange(next)}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            Import from Google Drive
            <Badge variant="mint" className="gap-1 text-[10px]">
              <ShieldCheck className="size-3" />
              Read-only
            </Badge>
          </DialogTitle>
          <DialogDescription>
            Connect once, then choose a folder and the documents you want. StrideApp
            downloads a copy, extracts page-aware text on this device, and keeps the
            original in your Drive.
          </DialogDescription>
        </DialogHeader>

        {!mode ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-2xl border border-[#e8d9a8] bg-butter/40 p-4 text-[11.5px] leading-relaxed text-[#6b5312]">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>
                Google Drive is not configured on this build. Stride Cloud needs{" "}
                <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code>, or the
                web app needs <code>VITE_GOOGLE_CLIENT_ID</code> for the browser fallback.
                Until then, use a public Drive link from <strong>Add source → Paste link</strong>.
              </span>
            </div>
          </div>
        ) : !connected ? (
          <div className="space-y-4">
            <div className="rounded-3xl bg-primary-soft/40 p-5 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-3xl bg-card text-primary shadow-sm">
                <Cloud className="size-6" />
              </span>
              <h3 className="mt-3 font-display text-[18px]">
                {backend.signedIn
                  ? "Connect Google Drive to your account"
                  : "Continue with Google"}
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-[11.5px] leading-relaxed text-muted-foreground">
                {mode === "backend"
                  ? backend.signedIn
                    ? "This adds read-only Drive access to the Stride Cloud account already signed in on this device."
                    : "This creates your Stride Cloud account if needed, signs you in, and connects Drive. The same account works on Android, iPhone, macOS, Linux, or any browser."
                  : "The browser fallback keeps a short-lived Drive token in this tab only. Sign in to Stride Cloud for cross-device accounts."}
              </p>
              <Button className="mt-4" onClick={() => void connect()} disabled={connecting}>
                {connecting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Cloud className="size-4" />
                )}
                {connecting ? "Opening Google…" : "Continue with Google"}
                <ArrowRight className="size-4" />
              </Button>
            </div>

            {mode === "backend" && !backend.signedIn && (
              <div className="flex items-start gap-2 rounded-2xl bg-muted/50 p-3 text-[10.5px] leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span>
                  A Google account is enough — you do not need to create a separate password.
                  If you already use email and password, sign in first and then connect Drive.
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-primary-soft/30 p-3">
              <CheckCircle2 className="size-4 text-primary" />
              <p className="min-w-0 flex-1 truncate text-[11.5px]">
                {mode === "backend"
                  ? backend.server?.user?.email || "Google Drive connected"
                  : browserToken?.account || "Google Drive connected in this browser"}
              </p>
              <Badge variant="success">Connected</Badge>
              {mode === "browser" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    clearDriveConnection();
                    setBrowserToken(null);
                    setFiles([]);
                    setSelected(new Set());
                  }}
                >
                  Disconnect
                </Button>
              )}
            </div>

            <div className="space-y-2">
              <label
                htmlFor="drive-folder-url"
                className="block text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground"
              >
                Drive folder or file link
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="drive-folder-url"
                  value={folderUrl}
                  onChange={(event) => setFolderUrl(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void loadFolder(folderUrl);
                  }}
                  placeholder="https://drive.google.com/drive/folders/…"
                  inputMode="url"
                  autoComplete="off"
                  disabled={loadingFolder || importing}
                />
                <Button
                  variant="outline"
                  onClick={() => void loadFolder(folderUrl)}
                  disabled={loadingFolder || importing}
                  className="shrink-0"
                >
                  {loadingFolder ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Search className="size-4" />
                  )}
                  Browse
                </Button>
              </div>
              <p className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                <LinkIcon className="size-3" />
                Paste the folder link from Drive. Only that folder is listed; nothing is
                scanned in the background.
              </p>
            </div>

            {files.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium">
                    <FolderOpen className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate">{folderName || "Drive items"}</span>
                    <span className="text-muted-foreground">
                      · {pluralize(files.length, "item")}
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] text-muted-foreground">
                      {selected.size} selected
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={selectAll}
                      disabled={supportedFiles.length === 0 || importing}
                    >
                      Select all
                    </Button>
                    {selected.size > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelected(new Set())}
                        disabled={importing}
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                </div>

                <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-2xl border border-border p-2">
                  {files.map((file) => {
                    const folder =
                      file.mimeType === "application/vnd.google-apps.folder";
                    const supported = isSupportedDriveFile(file);
                    const checked = selected.has(file.id);
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => {
                          if (folder) {
                            const link = driveFolderUrl(file.id);
                            setFolderUrl(link);
                            void loadFolder(link);
                            return;
                          }
                          if (supported) toggleFile(file.id);
                        }}
                        disabled={importing || (!folder && !supported)}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                          checked
                            ? "bg-primary-soft/60"
                            : "hover:bg-muted/60",
                          !folder && !supported && "opacity-55",
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-8 shrink-0 place-items-center rounded-xl",
                            checked
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {folder ? (
                            <FolderOpen className="size-4" />
                          ) : checked ? (
                            <Check className="size-4" />
                          ) : (
                            <FileText className="size-4" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-medium">
                            {file.name}
                          </span>
                          <span className="block truncate text-[10px] text-muted-foreground">
                            {folder
                              ? "Folder · open"
                              : `${driveFileLabel(file)}${
                                  file.size ? ` · ${formatBytes(file.size)}` : ""
                                }${supported ? "" : " · unsupported"}`}
                          </span>
                        </span>
                        {folder ? (
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        ) : supported ? (
                          <span
                            className={cn(
                              "grid size-5 shrink-0 place-items-center rounded-full border",
                              checked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border",
                            )}
                          >
                            {checked && <Check className="size-3" />}
                          </span>
                        ) : (
                          <Badge variant="outline" className="text-[9px]">
                            Skip
                          </Badge>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {loadingFolder && (
              <div className="flex items-center gap-2 rounded-2xl bg-muted/50 p-3 text-[11px] text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Reading that Drive folder…
              </div>
            )}

            {!loadingFolder && files.length === 0 && folderName && (
              <p className="rounded-2xl bg-muted/50 p-3 text-[11px] text-muted-foreground">
                This folder has no items StrideApp can read. Try a folder with PDF, DOCX,
                PPTX, XLSX, text, CSV, JSON, HTML, Google Docs, Sheets, or Slides.
              </p>
            )}

            {progress && (
              <div className="rounded-2xl border border-border p-3">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
                    <span className="truncate">{progress.label}</span>
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {progress.current}/{progress.total}
                  </span>
                </div>
                <Progress
                  value={(progress.current / progress.total) * 100}
                  className="mt-2"
                />
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="whitespace-pre-line rounded-2xl border border-[#e8c9c1] bg-coral-soft/70 p-3 text-[11.5px] leading-relaxed text-destructive">
            {error}
          </p>
        )}

        <div className="flex items-start gap-2 rounded-2xl bg-muted/50 p-3 text-[10.5px] leading-relaxed text-muted-foreground">
          <Download className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            Read-only access is used only to download the files you select. The original
            stays in Drive; StrideApp keeps extracted text and page citations on this device.
          </span>
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <DialogClose asChild>
            <Button variant="outline" disabled={importing}>
              Cancel
            </Button>
          </DialogClose>
          {connected && selected.size > 0 && (
            <Button onClick={() => void importSelected()} disabled={importing}>
              {importing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              {importing
                ? "Importing…"
                : `Import ${pluralize(selected.size, "document")}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
