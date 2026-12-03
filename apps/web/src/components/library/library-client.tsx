
import { useMemo, useState } from "react";
import { Link } from "@/lib/router";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import {
  BookOpen,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Info,
  Library,
  ListChecks,
  Loader2,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  ShieldCheck,
  WifiOff,
} from "@/components/icons";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { db } from "@/lib/db/database";
import { toggleDocumentPin } from "@/lib/db/repositories";
import { relativeTime } from "@/lib/date";
import { useLibraryData } from "@/lib/hooks/use-data";
import { useBackend } from "@/lib/hooks/use-backend";
import { useOnline } from "@/lib/hooks/use-online";
import type { Chunk, DocumentStatus, StudyDocument } from "@/lib/types";
import { cn, formatBytes, pluralize, truncate } from "@/lib/utils";

type Filter = "all" | "ready" | "indexing" | "pinned";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "ready", label: "Ready" },
  { id: "indexing", label: "Indexing" },
  { id: "pinned", label: "Pinned" },
];

const statusBadge: Record<DocumentStatus, { label: string; variant: "success" | "butter" | "outline" | "coral" }> = {
  ready: { label: "Ready offline", variant: "success" },
  indexing: { label: "Indexing", variant: "butter" },
  queued: { label: "Queued", variant: "outline" },
  error: { label: "Needs attention", variant: "coral" },
};

const tintClass = {
  mint: "bg-primary-soft text-primary",
  butter: "bg-butter text-[#8a6a1f]",
  lavender: "bg-lavender text-[#4a3f72]",
  coral: "bg-coral-soft text-destructive",
};

const GITHUB_URL = import.meta.env.VITE_GITHUB_URL || "https://github.com/thedesigngrandmaster/strideapp";

export function LibraryClient() {
  const data = useLibraryData();
  const online = useOnline();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<StudyDocument | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const backend = useBackend(data?.profile?.backendUrl);

  const selectedChunks = useLiveQuery<Chunk[]>(
    async () =>
      selected ? db.chunks.where("documentId").equals(selected.id).sortBy("page") : [],
    [selected?.id],
  );

  const filtered = useMemo(() => {
    if (!data) return [];
    const search = query.trim().toLowerCase();
    return data.documents
      .filter((document) => {
        if (filter === "ready" && document.status !== "ready") return false;
        if (filter === "indexing" && document.status !== "indexing" && document.status !== "queued") {
          return false;
        }
        if (filter === "pinned" && !document.pinned) return false;
        if (!search) return true;
        return (
          document.name.toLowerCase().includes(search) ||
          document.folder.toLowerCase().includes(search) ||
          document.tags.some((tag) => tag.toLowerCase().includes(search))
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime();
      });
  }, [data, filter, query]);

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-52 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  const { documents, chunkCount, profile } = data;
  const ready = documents.filter((document) => document.status === "ready");
  const totalPages = ready.reduce((sum, document) => sum + document.pageCount, 0);
  const indexing = documents.filter(
    (document) => document.status === "indexing" || document.status === "queued",
  );

  const connectDrive = () => {
    if (!backend.reachable) {
      setSetupOpen(true);
      return;
    }
    const redirect = `${window.location.origin}/library/`;
    window.location.href = `${backend.base}/v1/auth/google/start?redirect=${encodeURIComponent(redirect)}`;
  };

  const syncNow = async () => {
    if (!online) {
      toast("You are offline", {
        description: "Your cached library is available. New Drive files will sync when you reconnect.",
      });
      return;
    }
    if (!backend.connected) {
      connectDrive();
      return;
    }
    if (!profile?.driveFolderId) {
      toast("Choose a Drive folder first", {
        description: "Add the folder ID in Settings → Google Drive & sync.",
      });
      return;
    }
    setSyncing(true);
    try {
      const result = await api.syncDrive(profile.backendUrl, profile.driveFolderId);
      toast(`Queued ${pluralize(result.queued, "file")} for indexing`, {
        description: "Text extraction runs in the background. Originals stay in Drive.",
      });
      await backend.refresh();
    } catch (error) {
      toast("Could not start the Drive sync", {
        description: error instanceof Error ? error.message : "Check the API connection.",
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="stagger space-y-5">
      <PageHeader
        eyebrow="Library"
        title="Your sources, without the disk tax."
        description="Drive stays the source of truth. StrideApp keeps only extracted text and page maps so your device stays light and your answers stay cited."
        action={
          <>
            <Button variant="outline" onClick={() => void syncNow()} disabled={syncing}>
              {syncing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              Sync Drive
            </Button>
            {backend.connected ? (
              <Button onClick={() => void syncNow()}>
                <Cloud className="size-4" />
                Drive connected
              </Button>
            ) : (
              <Button onClick={connectDrive}>
                <Cloud className="size-4" />
                Connect Google Drive
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MiniStat label="Documents" value={documents.length} hint={`${ready.length} ready offline`} icon={Library} />
        <MiniStat label="Pages indexed" value={totalPages} hint={`${chunkCount} passages`} icon={FileText} />
        <MiniStat
          label="Indexing"
          value={indexing.length}
          hint={online ? "Background jobs" : "Waiting for connection"}
          icon={RefreshCw}
        />
        <MiniStat
          label="Drive"
          value={backend.connected ? "Linked" : "Not linked"}
          hint={backend.connected ? "Read-only access" : "Demo library active"}
          icon={backend.connected ? Cloud : CloudOff}
        />
      </div>

      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search titles, folders, tags…"
                className="pl-10"
                aria-label="Search library"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 font-display text-[12px] font-medium transition-colors",
                    filter === item.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-secondary",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-3xl bg-primary-soft text-primary">
              <FolderOpen className="size-6" />
            </span>
            <h2 className="mt-4 text-xl">No documents match that.</h2>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Clear the search, change the filter, or connect a Drive folder to index new
              material.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="outline" onClick={() => { setQuery(""); setFilter("all"); }}>
                Clear filters
              </Button>
              <Button onClick={connectDrive}>
                <Cloud className="size-4" />
                Connect Drive
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((document) => (
            <DocumentCard
              key={document.id}
              document={document}
              onOpen={() => setSelected(document)}
              onPin={() => void toggleDocumentPin(document.id)}
              online={online}
            />
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="bg-primary-soft/30">
          <CardContent className="flex gap-3 p-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-card text-primary">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <p className="font-display text-[15px] font-medium">Only text is kept on device.</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                The Go worker streams each file, extracts the text, stores page-aware chunks, and
                deletes the temporary file. Originals remain in Google Drive.
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-butter/30">
          <CardContent className="flex gap-3 p-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-card text-[#8a6a1f]">
              <HardDrive className="size-5" />
            </span>
            <div>
              <p className="font-display text-[15px] font-medium">Index once, use offline.</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                Once a document is ready, its passages, quizzes, and answers stay available
                without a connection. Only new indexing needs the network.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Document detail */}
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <Badge variant={statusBadge[selected.status].variant}>
                    {statusBadge[selected.status].label}
                  </Badge>
                  {selected.pinned && <Badge variant="honey">Pinned</Badge>}
                  {selected.tags.map((tag) => (
                    <Badge key={tag} variant="outline">{tag}</Badge>
                  ))}
                </div>
                <DialogTitle className="text-[24px]">{selected.name}</DialogTitle>
                <DialogDescription className="flex items-center gap-1.5">
                  <FolderOpen className="size-3.5" />
                  {selected.folder}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: "Pages", value: selected.pageCount },
                  { label: "Size", value: formatBytes(selected.sizeBytes) },
                  { label: "Modified", value: relativeTime(selected.modifiedAt) },
                  { label: "Passages", value: selectedChunks?.length ?? 0 },
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl bg-muted/50 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
                    <p className="mt-0.5 font-display text-[14px]">{item.value}</p>
                  </div>
                ))}
              </div>

              {selected.status === "indexing" && (
                <div className="rounded-2xl border border-[#e8d9a8] bg-butter/40 p-4">
                  <div className="flex items-center justify-between text-[11px] text-[#6b5312]">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="size-3.5 animate-spin" />
                      Extracting text
                    </span>
                    <span>{selected.progress}%</span>
                  </div>
                  <Progress value={selected.progress} className="mt-2 bg-card" indicatorClassName="bg-[#c49a2b]" />
                  {!online && (
                    <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-[#6b5312]">
                      <WifiOff className="size-3" />
                      Waiting for a connection to continue.
                    </p>
                  )}
                </div>
              )}

              <div>
                <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Passage preview
                </p>
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {(selectedChunks ?? []).slice(0, 4).map((chunk) => (
                    <div key={chunk.id} className="rounded-2xl border border-border bg-card p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-primary">p. {chunk.page}</p>
                        <p className="truncate text-[10px] text-muted-foreground">{chunk.heading}</p>
                      </div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                        {truncate(chunk.text, 220)}
                      </p>
                    </div>
                  ))}
                  {(selectedChunks?.length ?? 0) === 0 && (
                    <p className="rounded-2xl bg-muted/40 p-4 text-[12px] text-muted-foreground">
                      No passages cached yet. This document is still waiting to be indexed.
                    </p>
                  )}
                </div>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    void toggleDocumentPin(selected.id);
                    setSelected({ ...selected, pinned: !selected.pinned });
                  }}
                >
                  {selected.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
                  {selected.pinned ? "Unpin" : "Pin"}
                </Button>
                <DialogClose asChild>
                  <Button variant="outline">Close</Button>
                </DialogClose>
                <Link href={`/quiz/?topic=${encodeURIComponent(selected.tags[0] ?? "")}`}>
                  <Button>
                    <ListChecks className="size-4" />
                    Practice this topic
                  </Button>
                </Link>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Drive setup */}
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent>
          <DialogHeader>
            <div className="mb-1 flex items-center gap-2">
              <Badge variant="mint" className="gap-1.5">
                <Cloud className="size-3" />
                Google Drive
              </Badge>
              <Badge variant="outline">Read-only</Badge>
            </div>
            <DialogTitle>Connect Drive in three steps</DialogTitle>
            <DialogDescription>
              The demo library works now. To index your real folders, start the Go API and create
              a Google OAuth client.
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-3">
            {[
              "Start the Go API and set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.",
              "Add the callback URL to Google Cloud Console and enable the Drive API.",
              "Come back here, connect Drive, and paste your folder ID in Settings.",
            ].map((step, index) => (
              <li key={step} className="flex gap-3 text-[12.5px] leading-relaxed text-muted-foreground">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-[11px] font-medium text-primary">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <div className="rounded-2xl bg-muted/50 p-3 text-[11px] leading-relaxed text-muted-foreground">
            <Info className="mb-1 size-3.5 text-primary" />
            StrideApp asks for read-only Drive access. It never edits, deletes, or shares your files.
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Not now</Button>
            </DialogClose>
            <Button asChild>
              <a
                href={`${GITHUB_URL}/blob/main/docs/GOOGLE_DRIVE_SETUP.md`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="size-4" />
                Open setup guide
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MiniStat({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint: string;
  icon: typeof Library;
}) {
  return (
    <div className="card-soft flex items-start gap-3 p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{label}</p>
        <p className="mt-0.5 font-display text-[22px] leading-none">{value}</p>
        <p className="mt-1 truncate text-[10px] text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}

function DocumentCard({
  document,
  onOpen,
  onPin,
  online,
}: {
  document: StudyDocument;
  onOpen: () => void;
  onPin: () => void;
  online: boolean;
}) {
  const status = statusBadge[document.status];
  return (
    <Card className="group flex flex-col transition-shadow hover:shadow-lift">
      <CardContent className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <span className={cn("grid size-11 place-items-center rounded-2xl", tintClass[document.accent])}>
            <FileText className="size-5" />
          </span>
          <div className="flex items-center gap-1">
            <Badge variant={status.variant}>{status.label}</Badge>
            <button
              onClick={onPin}
              className="grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={document.pinned ? "Unpin document" : "Pin document"}
            >
              {document.pinned ? <Pin className="size-3.5 fill-current" /> : <Pin className="size-3.5" />}
            </button>
          </div>
        </div>

        <button onClick={onOpen} className="mt-3 text-left">
          <h3 className="line-clamp-2 text-[16px] leading-snug transition-colors group-hover:text-primary">
            {document.name}
          </h3>
          <p className="mt-1 flex items-center gap-1 truncate text-[10.5px] text-muted-foreground">
            <FolderOpen className="size-3 shrink-0" />
            {document.folder}
          </p>
        </button>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {document.tags.map((tag) => (
            <Badge key={tag} variant="outline">{tag}</Badge>
          ))}
        </div>

        <div className="mt-auto pt-4">
          {document.status === "indexing" ? (
            <div>
              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span>{online ? "Indexing text" : "Waiting for connection"}</span>
                <span>{document.progress}%</span>
              </div>
              <Progress value={document.progress} className="mt-1.5 h-2" />
            </div>
          ) : (
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>{document.pageCount} pages · {formatBytes(document.sizeBytes)}</span>
              <span>{relativeTime(document.modifiedAt)}</span>
            </div>
          )}
          <div className="mt-3 flex items-center gap-1.5">
            <Button variant="soft" size="sm" className="flex-1" onClick={onOpen}>
              <BookOpen className="size-3.5" />
              Details
            </Button>
            <Link href={`/quiz/?topic=${encodeURIComponent(document.tags[0] ?? "")}`} className="flex-1">
              <Button variant="outline" size="sm" className="w-full">
                <ListChecks className="size-3.5" />
                Practice
              </Button>
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
