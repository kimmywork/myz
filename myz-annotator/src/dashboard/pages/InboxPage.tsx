import { Button, SelectionBar, UndoBar } from "@myz/dashboard-ui";
import { IconSearch } from "@myz/shared/icons";
import { formatDateTime } from "@myz/shared/recordDisplay";
import { computed, defineComponent } from "vue";
import { useRouter } from "vue-router";
import DashboardWorkspaceLayout from "../components/DashboardWorkspaceLayout.jsx";
import type { WorkspacePageControls } from "../components/DashboardWorkspaceLayout.jsx";
import DeleteConfirmPopover from "../components/DeleteConfirmPopover.jsx";
import { useDeleteStore } from "../stores/delete.js";
import { useHighlightsStore } from "../stores/highlights.js";
import InboxDetailPanel from "./inbox/InboxDetailPanel.jsx";
import InboxList from "./inbox/InboxList.jsx";
import InboxSidebar from "./inbox/InboxSidebar.jsx";
import { useInboxQueue } from "./inbox/useInboxQueue.js";
import { sortRecordsForPage } from "@/dashboard/utils/records.js";

export default defineComponent({
  name: "InboxPage",
  setup() {
    const a = useInboxQueue();
    const deleteStore = useDeleteStore();
    const highlightsStore = useHighlightsStore();
    const router = useRouter();

    // The whole page's records are marked on the snapshot, not just the one
    // being read — exactly like the library's 详情 view. The active item may
    // still be pending (and therefore absent from the library projection), so
    // add it explicitly when needed.
    const detailPageKey = computed(
      () =>
        a.detailItem.value?.record.sourceUrl ||
        a.detailItem.value?.record.url ||
        "",
    );
    const detailPageRecords = computed(() => {
      const active = a.detailItem.value?.record;
      if (!active || !detailPageKey.value) return [];
      const samePage = highlightsStore.highlights.filter(
        (record) =>
          (record.sourceUrl || record.url || "") === detailPageKey.value,
      );
      const records = samePage.some((record) => record.id === active.id)
        ? samePage
        : [active, ...samePage];
      return sortRecordsForPage(records, "range").map((record) => ({
        id: record.id,
        text: record.text,
        anchorText: record.anchorText,
        note: record.note,
        color: record.color,
        style: record.style,
      }));
    });

    return () => (
      <DashboardWorkspaceLayout
        navHidden={Boolean(a.detailItem.value)}
        panelOpen={Boolean(a.detailItem.value)}
        panelWide
        onClosePanel={a.closeDetail}
      >
        {{
          nav: ({ closeNav }: WorkspacePageControls) => (
            <InboxSidebar api={a} onNavigate={closeNav} />
          ),
          panel: () =>
            a.detailItem.value ? (
              <InboxDetailPanel
                item={a.detailItem.value}
                pageRecords={detailPageRecords.value}
                onSelectRecord={(recordId) => {
                  // A mark on the snapshot may belong to another Inbox tab
                  // (or to a kept/archived record outside this tab entirely).
                  const item =
                    a.tabItems.value.find(
                      (candidate) => candidate.record.id === recordId,
                    ) ??
                    a.workingSet.value.find(
                      (candidate) => candidate.record.id === recordId,
                    );
                  if (item) a.openDetail(item);
                  else void router.push(`/highlights/${recordId}`);
                }}
                onClose={a.closeDetail}
                onRemoveTag={(tag) => {
                  const item = a.detailItem.value;
                  if (item) void a.removeTag(item, tag);
                }}
              />
            ) : null,
          default: ({ openNav }: WorkspacePageControls) => (
            <section class="flex min-h-0 flex-col gap-4 p-4">
              <header class="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 class="text-heading font-semibold text-text">Inbox</h2>
                  <p class="text-caption text-muted">
                    待处理 {a.queue.value?.counts.pending ?? 0} 条
                    {a.queue.value?.oldestPendingAt
                      ? ` · 最早积压 ${formatDateTime(a.queue.value.oldestPendingAt)}`
                      : ""}
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    class="btn min-[900px]:hidden"
                    type="button"
                    onClick={openNav}
                  >
                    筛选 / 标签
                  </button>
                  <button
                    class="btn"
                    type="button"
                    onClick={() => {
                      a.focusMode.value = !a.focusMode.value;
                      a.focusIndex.value = 0;
                    }}
                  >
                    {a.focusMode.value ? "退出专注" : "专注处理"}
                  </button>
                </div>
              </header>

              {deleteStore.message ? (
                <UndoBar
                  message={deleteStore.message}
                  onUndo={deleteStore.undo}
                  onPause={deleteStore.pause}
                  onResume={deleteStore.resume}
                />
              ) : null}

              <div class="min-w-0 space-y-3">
                <div class="relative min-w-0">
                  <IconSearch
                    size={16}
                    class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted"
                  />
                  <input
                    type="search"
                    placeholder="搜索原文、批注、标题、标签、来源"
                    value={a.query.value}
                    onInput={(event: Event) =>
                      (a.query.value = (event.target as HTMLInputElement).value)
                    }
                    class="h-9 w-full rounded-control border border-line bg-surface pl-8 pr-3 text-compact text-text"
                  />
                </div>
                <datalist id="inbox-tag-options">
                  {a.allTags.value.map((tag) => (
                    <option key={tag} value={tag} />
                  ))}
                </datalist>

                {a.activeTag.value ? (
                  <p class="text-caption text-muted">
                    已筛选标签「{a.activeTag.value}」·
                    <button
                      class="btn-link"
                      type="button"
                      onClick={() => (a.activeTag.value = null)}
                    >
                      清除
                    </button>
                  </p>
                ) : null}

                {a.selected.value.size > 0 && !a.focusMode.value ? (
                  <SelectionBar
                    count={a.selected.value.size}
                    total={a.tabItems.value.length}
                    allSelected={a.allVisibleSelected()}
                    onToggleAll={a.toggleAllVisible}
                    onClear={a.clearSelection}
                  >
                    {{
                      actions: () => (
                        <>
                          <Button
                            size="sm"
                            onClick={() => a.batchStatus("kept", "已保留")}
                          >
                            批量保留
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => a.batchStatus("archived", "已归档")}
                          >
                            批量归档
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => a.batchStatus("snoozed", "已稍后")}
                          >
                            批量稍后
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => void a.batchDelete()}
                          >
                            批量删除
                          </Button>
                        </>
                      ),
                    }}
                  </SelectionBar>
                ) : null}

                {a.undo.value ? (
                  <div
                    class="flex items-center gap-2 text-caption"
                    role="status"
                    aria-live="polite"
                  >
                    <span>{a.undo.value.label}</span>
                    <button
                      class="btn btn-small"
                      type="button"
                      onClick={() => void a.revertUndo()}
                    >
                      撤销
                    </button>
                  </div>
                ) : null}

                {a.status.value ? (
                  <p
                    class="text-caption text-muted"
                    role="status"
                    aria-live="polite"
                  >
                    {a.status.value}
                  </p>
                ) : null}

                <InboxList api={a} />
              </div>

              <DeleteConfirmPopover />
            </section>
          ),
        }}
      </DashboardWorkspaceLayout>
    );
  },
});
