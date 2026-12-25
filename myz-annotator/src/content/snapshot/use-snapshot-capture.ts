/**
 * "Save the page" from a record (§I8 / §3.4, revised 2026-11-24), run in the
 * content script because only it has the live DOM.
 *
 * The snapshot is **page-bound** and is the page's **span around its
 * records**: everything from the first highlighted block to the last, plus a
 * little context (see `truncate.ts`). One rule for every page — article or
 * endless feed — because the span is bounded by the records themselves.
 *
 * Every outcome ends in a message the user can read — success or failed —
 * because the one thing this must never do is leave them believing a snapshot
 * exists when it does not.
 */
import { createLogger } from "@myz/shared/logger";
import { recordAnchorText } from "@myz/shared/recordDisplay";
import { ref } from "vue";
import { useNotificationStore } from "../stores/notification-store.js";
import type { ExtractedSnapshot } from "./extract.js";
import { extractSnapshot } from "./extract.js";
import { invoke } from "@/messaging/invoke.js";

const log = createLogger("snapshot-capture");

export function useSnapshotCapture() {
  const notify = useNotificationStore();
  const saving = ref(false);

  /**
   * Saves the page's snapshot.
   *
   * @param recordText The record the capture started from — one of the texts
   *   that define the span (redundant with the page's records, kept for
   *   clarity at the call site).
   */
  async function save(
    recordText?: string,
    options: { quiet?: boolean } = {},
  ): Promise<boolean> {
    if (saving.value) return false;
    saving.value = true;
    // Auto-capture on save already has a "已保存" toast; don't stack another.
    const note = (message: string) => {
      if (options.quiet) log.info(message);
      else notify.notify({ message });
    };
    try {
      const url = window.location.href;
      // 这页全部划线的文本：快照范围 = 包含它们的连续区域。
      let recordTexts: Array<string | undefined> = [];
      let lookupFailed = false;
      try {
        const records = await invoke("myz:getHighlightsForUrl", { url });
        recordTexts = (records ?? []).map(
          (record: { text?: string; anchorText?: string }) =>
            recordAnchorText({
              text: record.text || "",
              anchorText: record.anchorText,
            }),
        );
      } catch (error) {
        // 查询失败不等于「这页没有划线」：只按起始那条定范围会把同页其他
        // 划线挡在快照外，还会覆盖掉上一份完整快照（CodeRabbit #136）。
        // 宁可整根兜底——「足够完整」优先，单张上限是极端情况的兜底。
        lookupFailed = true;
        log.warn(
          "record lookup failed; capturing the whole readable root",
          error,
        );
      }
      // 上面的 await 期间页面可能已经跳转（SPA）：那时 document 是**新页面**
      // 的 DOM，用旧 url 存下去会覆盖旧页面的快照（CodeRabbit #136）。
      if (window.location.href !== url) {
        note("页面已经切换，快照未保存");
        return false;
      }
      const snapshot: ExtractedSnapshot = lookupFailed
        ? extractSnapshot(document, url)
        : extractSnapshot(document, url, {
            anchorText: recordText,
            recordTexts,
          });
      if (!snapshot.html) {
        note("页面正文为空，无法保存快照");
        return false;
      }

      const result = await invoke("myz:saveSnapshot", {
        url: snapshot.url,
        title: snapshot.title,
        html: snapshot.html,
        css: snapshot.css,
        bytes: snapshot.bytes,
      });

      if (!result?.ok) {
        // Never pretend: the quota failure is shown as a failure.
        note(result?.error ?? "快照保存失败");
        return false;
      }
      if (result.announceEviction) {
        note("已保存快照；空间不足，最旧的快照已被清理");
      } else {
        note("已保存快照");
      }
      return true;
    } catch (error) {
      note(`快照保存失败：${(error as Error).message}`);
      return false;
    } finally {
      saving.value = false;
    }
  }

  return { saving, save };
}
