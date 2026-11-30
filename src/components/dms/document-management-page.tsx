"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAudit } from "@/components/audit/use-audit";
import { FlaskConical, Info } from "lucide-react";
import type { DmsApi } from "@/lib/dms/client/api";
import { toDmsError } from "@/lib/dms/errors";
import { DashboardHeader } from "./dashboard-header";
import { DeleteConfirmationDialog } from "./delete-confirmation-dialog";
import { DocumentDetailsPanel } from "./document-details-panel";
import { DocumentGrid } from "./document-grid";
import { DocumentToolbar } from "./document-toolbar";
import { DocumentsBulkBar } from "./documents-bulk-bar";
import { ExpiringDocuments } from "./expiring-documents";
import { SelectAllRow, useSelection } from "@/components/ui/bulk-bar";
import { FolderGrid } from "./folder-grid";
import { EmptyState, ErrorState, LoadingSkeleton } from "./states";
import { Toaster } from "./toaster";
import { TeamDialog } from "./team-dialog";
import { UploadDialog } from "./upload-dialog";
import { useDocumentManager } from "./use-document-manager";

const MODE_NOTICE: Record<DmsApi["mode"], string | null> = {
  demo: "Preview only. Changes stay in this browser tab and are not saved or uploaded anywhere.",
  dev: "Development mode: data is held in server memory and is not persisted. Configure Supabase to use a real database.",
  live: null,
};

/** The whole workspace UI. Data access is injected through `api`; this component owns no I/O. */
export function DocumentManagementPage({ api, startUpload, initialSearch, embedded }: { api: DmsApi; startUpload?: boolean; initialSearch?: string; embedded?: boolean }) {
  const m = useDocumentManager(api, initialSearch);
  const audit = useAudit();
  const [uploadOpen, setUploadOpen] = useState(!!startUpload);
  const [uploadFolder, setUploadFolder] = useState<string | null>(null);
  const [teamOpen, setTeamOpen] = useState(false);
  const [emptying, setEmptying] = useState(false);
  const sel = useSelection();
  const [expiryVersion, setExpiryVersion] = useState(0);

  const openUpload = () => {
    setUploadFolder(m.query.folderId);
    setUploadOpen(true);
  };

  // Several uploads finishing together should trigger one refresh.
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { reload } = m;
  const onUploaded = useCallback((doc?: { displayName?: string; originalName?: string }) => {
    if (doc) audit("uploaded", doc.displayName || doc.originalName || "a document", "Documents", "/app");
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => void reload(), 250);
  }, [reload, audit]);
  useEffect(() => () => void (refreshTimer.current && clearTimeout(refreshTimer.current)), []);

  const uploadVersion = useCallback(
    async (documentId: string, file: File) => {
      const target = m.detail;
      try {
        await api.uploadFile({ file, documentId, folderId: target?.folderId ?? null });
        m.notify("success", "New version uploaded.");
        await Promise.all([m.reloadDetail(), m.reload()]);
      } catch (e) {
        m.notify("error", toDmsError(e).message);
      }
    },
    [api, m],
  );

  const notice = MODE_NOTICE[api.mode];
  const { boot, query } = m;
  const filtered = Boolean(query.search || query.category || query.fileType || query.tag);

  let emptyVariant: Parameters<typeof EmptyState>[0]["variant"] = "all";
  if (filtered) emptyVariant = "search";
  else if (query.view !== "all") emptyVariant = query.view;
  else if (query.folderId) emptyVariant = "folder";

  return (
    <div className="rounded-xl border bg-card shadow-panel" data-testid="workspace">
      {notice && (
        <div
          role="note"
          className="flex items-start gap-2 rounded-t-xl px-5 pt-3 text-xs text-muted-foreground sm:px-8"
        >
          {api.mode === "demo" ? <Info className="mt-px size-3 shrink-0 text-brand-indigo" aria-hidden /> : <FlaskConical className="mt-px size-3 shrink-0 text-amber-500" aria-hidden />}
          <p>{notice}</p>
        </div>
      )}

      <div className="space-y-6 p-5 sm:p-8">
        {m.bootState === "error" ? (
          <ErrorState title="Could not load your workspace" message={m.bootError} onRetry={m.retryBootstrap} />
        ) : (
          <>
            <DashboardHeader
              headingLevel={embedded ? 2 : 1}
              usage={boot?.usage ?? null}
              canUpload={m.perms.write && !!boot}
              onUpload={openUpload}
              onTeam={api.capabilities.team && m.perms.team && boot ? () => setTeamOpen(true) : undefined}
            />

            <FolderGrid
              folders={boot?.folders ?? []}
              totalCount={boot?.usage.documentCount ?? 0}
              activeFolderId={query.folderId}
              canManage={m.perms.folders}
              loading={!boot}
              onSelect={(id) => m.patchQuery({ folderId: id, view: query.view === "trash" ? "all" : query.view })}
              onCreate={m.createFolder}
              onRename={m.renameFolder}
              onDelete={m.deleteFolder}
            />

            <ExpiringDocuments api={api} version={expiryVersion} onOpen={(id) => void m.openDocument(id)} />

            <section aria-labelledby="library-heading" className="space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id="library-heading" className="text-sm font-semibold">
                  {m.activeFolder ? m.activeFolder.name : query.view === "trash" ? "Trash" : "All documents"}
                </h3>
              </div>
              <DocumentToolbar
                query={query}
                tags={boot?.tags ?? []}
                trashCount={boot?.trashCount ?? 0}
                onChange={m.patchQuery}
                onEmptyTrash={m.perms.purge ? () => setEmptying(true) : undefined}
              />

              {m.listState === "loading" && <LoadingSkeleton />}
              {m.listState === "error" && <ErrorState message={m.listError} onRetry={() => void m.reload({ meta: false })} />}
              {m.listState === "ready" && m.items.length === 0 && (
                <EmptyState
                  variant={emptyVariant}
                  onUpload={m.perms.write ? openUpload : undefined}
                  onClearFilters={() => m.patchQuery({ search: "", category: null, fileType: null, tag: null })}
                />
              )}
              {m.listState === "ready" && m.items.length > 0 && query.view !== "trash" && m.perms.write && (
                <SelectAllRow count={sel.size} total={m.items.length} noun="documents" onSelectAll={() => sel.set(m.items.map((d) => d.id))} onClear={sel.clear} />
              )}
              {m.listState === "ready" && m.items.length > 0 && query.view !== "trash" && m.perms.write && (
                <DocumentsBulkBar
                  selected={m.items.filter((d) => sel.has(d.id))}
                  total={m.items.length}
                  folders={boot?.folders ?? []}
                  onSelectAll={() => sel.set(m.items.map((d) => d.id))}
                  onClear={sel.clear}
                  onMove={async (folderId) => {
                    const picked = m.items.filter((d) => sel.has(d.id));
                    for (const d of picked) await m.update(d.id, { folderId });
                    m.notify("success", `${picked.length} document${picked.length === 1 ? "" : "s"} moved.`);
                    sel.clear();
                  }}
                  onTag={async (tag) => {
                    const picked = m.items.filter((d) => sel.has(d.id));
                    for (const d of picked) if (!d.tags.includes(tag)) await m.update(d.id, { tags: [...d.tags, tag] });
                    m.notify("success", `Tag “${tag}” added to ${picked.length} document${picked.length === 1 ? "" : "s"}.`);
                  }}
                  onStar={async (starred) => {
                    const picked = m.items.filter((d) => sel.has(d.id));
                    for (const d of picked) if (!!d.starred !== starred) await m.update(d.id, { starred });
                    m.notify("success", `${picked.length} document${picked.length === 1 ? "" : "s"} ${starred ? "starred" : "unstarred"}.`);
                  }}
                  onTrash={async () => {
                    const picked = m.items.filter((d) => sel.has(d.id));
                    let n = 0;
                    for (const d of picked) if (await m.remove(d, false)) n++;
                    sel.clear();
                    setExpiryVersion((v) => v + 1);
                    if (n < picked.length) m.notify("error", `${picked.length - n} could not be moved (starred documents stay).`);
                  }}
                />
              )}
              {m.listState === "ready" && m.items.length > 0 && (
                <DocumentGrid
                  selected={sel.ids}
                  onToggleSelect={sel.toggle}
                  items={m.items}
                  total={m.total}
                  folders={boot?.folders ?? []}
                  inTrash={query.view === "trash"}
                  canEdit={m.perms.write}
                  hasMore={m.hasMore}
                  loadingMore={m.loadingMore}
                  onOpen={(id) => void m.openDocument(id)}
                  onToggleStar={m.toggleStar}
                  onRestore={m.restore}
                  onDownload={(d) => void m.download(d)}
                  onSend={(d) => void m.send(d)}
                  onDelete={(d) => void m.remove(d, false)}
                  onLoadMore={m.loadMore}
                />
              )}
            </section>
          </>
        )}
      </div>

      {boot && (
        <UploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          api={api}
          limits={boot.limits}
          folders={boot.folders}
          folderId={uploadFolder}
          onFolderChange={setUploadFolder}
          usage={boot.usage}
          onUploaded={onUploaded}
        />
      )}
      {boot && api.capabilities.team && m.perms.team && (
        <TeamDialog
          open={teamOpen}
          onOpenChange={setTeamOpen}
          api={api}
          myRole={boot.role}
          myUserId={boot.user.id}
          onNotify={m.notify}
        />
      )}
      <DeleteConfirmationDialog
        open={emptying}
        onOpenChange={setEmptying}
        title="Empty trash?"
        description="Every document in Trash is deleted permanently, along with its versions. Starred documents are kept. This cannot be undone."
        confirmLabel="Empty trash"
        onConfirm={m.emptyTrash}
      />
      <DocumentDetailsPanel manager={m} onUploadVersion={uploadVersion} />
      <Toaster notices={m.notices} onDismiss={m.dismissNotice} />
    </div>
  );
}
