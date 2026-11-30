import type { MyZRecord } from "@myz/shared/types";
import { defineComponent, onMounted, ref, watch } from "vue";
import type { PropType } from "vue";
import { invoke } from "@/messaging/invoke.js";

/**
 * Full-size preview for an image record. The library rows only carry an
 * attachment *reference* (bytes stay in the local capture cache), so the
 * payload is fetched on open. Synced records from another device legitimately
 * have no bytes here — show an honest placeholder rather than a broken image.
 */
export const RecordImagePreview = defineComponent({
  name: "RecordImagePreview",
  props: {
    record: { type: Object as PropType<MyZRecord>, required: true },
  },
  setup(props) {
    const src = ref("");
    const loading = ref(true);
    const missing = ref(false);

    async function load() {
      loading.value = true;
      missing.value = false;
      src.value = "";
      const assetId = props.record.attachments?.[0]?.assetId;
      if (!assetId) {
        missing.value = true;
        loading.value = false;
        return;
      }
      try {
        const asset = await invoke("myz:getStagedAsset", { id: assetId });
        const found = asset?.dataUrl || asset?.thumb;
        if (found) src.value = found;
        else missing.value = true;
      } catch {
        missing.value = true;
      } finally {
        loading.value = false;
      }
    }

    onMounted(() => void load());
    watch(
      () => props.record.id,
      () => void load(),
    );

    return () => (
      <div
        class="flex min-h-0 flex-col items-center gap-3"
        data-testid="record-image-preview"
      >
        {src.value ? (
          <img
            src={src.value}
            alt={props.record.title || "图片"}
            class="max-h-[70vh] max-w-full rounded-panel bg-bg object-contain"
          />
        ) : loading.value ? (
          <p class="text-compact text-muted">正在读取图片…</p>
        ) : (
          <div class="rounded-panel border border-line bg-surface-2 px-4 py-8 text-center text-compact text-muted">
            图片不在本机（可能是另一台设备同步过来的记录）
          </div>
        )}
        <p class="text-caption text-muted">
          {props.record.title || "图片"}
          {props.record.attachments?.[0]?.width
            ? ` · ${props.record.attachments[0].width}×${props.record.attachments[0].height}`
            : ""}
        </p>
      </div>
    );
  },
});
