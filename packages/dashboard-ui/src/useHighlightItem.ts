import {
  Bookmark,
  FileText,
  Highlighter,
  Image as ImageIcon,
} from "@lucide/vue"
import { type MyZRecord, RECORD_KINDS, getRecordKind } from "@myz/shared"
import { computed, ref } from "vue"
import type { PropType } from "vue"
import type { HighlightItemAction } from "./highlightMeta"

const KIND_ICON: Record<string, typeof Bookmark> = {
  [RECORD_KINDS.BOOKMARK]: Bookmark,
  [RECORD_KINDS.HIGHLIGHT]: Highlighter,
  [RECORD_KINDS.CLIP]: FileText,
  [RECORD_KINDS.IMAGE]: ImageIcon,
}

interface HighlightItemProps {
  record?: MyZRecord
  formatInline?: (value: string) => string
  formatDateTime?: (value: string) => string
  renderHighlight?: (record: MyZRecord) => string
  formatNote?: (value: string) => string
  onAction?: (
    action: HighlightItemAction,
    record: MyZRecord,
    event?: MouseEvent,
  ) => void
  /** Batch selection (§4.31): checked state and its toggle handler. */
  selected?: boolean
  onToggleSelect?: (record: MyZRecord) => void
}

export const highlightItemProps = {
  record: {
    type: Object as PropType<MyZRecord>,
    required: true,
  },
  formatInline: {
    type: Function as PropType<(value: string) => string>,
    required: true,
  },
  formatDateTime: {
    type: Function as PropType<(value: string) => string>,
    required: true,
  },
  renderHighlight: {
    type: Function as PropType<(record: MyZRecord) => string>,
    required: true,
  },
  formatNote: {
    type: Function as PropType<(value: string) => string>,
    required: true,
  },
  onAction: Function as PropType<
      (action: HighlightItemAction, record: MyZRecord, event?: MouseEvent) => void
    >,
  selected: { type: Boolean, default: false },
  onToggleSelect: Function as PropType<(record: MyZRecord) => void>,
}

export function useHighlightItem(props: HighlightItemProps) {
  const record = () => props.record!
  const kind = computed(() => getRecordKind(record()))
  const tags = computed(() => record().tags || [])
  const showAllTags = ref(false)
  const maxVisibleTags = 5

  const visibleTags = computed(() =>
    showAllTags.value ? tags.value : tags.value.slice(0, maxVisibleTags),
  )
  const hiddenTagsCount = computed(() =>
    Math.max(0, tags.value.length - maxVisibleTags),
  )

  const kindIcon = KIND_ICON[kind.value] || Highlighter
  /**
   * PDF/EPUB records are documents, not web pages: their `title` is the file
   * name / work name, while `hostname` is at best "本地文件" or the host that
   * served an online PDF (§4.20). Prefer the title for those records; web
   * records keep showing their host.
   */
  const isDocument = computed(
    () => Boolean(record().pdfLocator || record().epubLocator),
  )
  const sourceTitle = computed(() => {
    if (isDocument.value && record().title) return record().title!
    return record().hostname || record().url || ""
  })
  const sourceLabel = computed(() => {
    const points = Array.from(sourceTitle.value)
    return points.length > 20 ? `${points.slice(0, 20).join("")}...` : sourceTitle.value
  })

  const isPdf = computed(() => Boolean(record().pdfLocator))
  const isEpub = computed(() => Boolean(record().epubLocator))
  const pageLabel = computed(() => {
    const pageNumber = record().pdfLocator?.pageNumber
    if (pageNumber) {
      return `第 ${pageNumber} 页`
    }
    const book = record().epubLocator
    if (book) {
      return `第 ${book.spineIndex + 1} 章`
    }
    return ""
  })

  return {
    kind,
    visibleTags,
    hiddenTagsCount,
    showAllTags,
    kindIcon,
    sourceLabel,
    sourceTitle,
    isPdf,
    pageLabel,
    isEpub,
    isClip: computed(() => kind.value === RECORD_KINDS.CLIP),
    isImage: computed(() => kind.value === RECORD_KINDS.IMAGE),
    isHighlight: computed(() => kind.value === RECORD_KINDS.HIGHLIGHT),
  }
}
