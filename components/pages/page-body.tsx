"use client"

import { useRef } from "react"

import {
  BlockEditor,
  type BlockEditorHandle,
} from "@/components/blocks/block-editor"
import { PageTitle } from "@/components/pages/page-title"
import type { BlockSummary } from "@/lib/block-content"

/** The editable title and blocks; Enter in the title moves into the blocks. */
export function PageBody({
  pageId,
  title,
  titleMaxLength,
  blocks,
}: {
  pageId: string
  title: string
  titleMaxLength: number
  blocks: BlockSummary[]
}) {
  const editor = useRef<BlockEditorHandle>(null)

  return (
    <>
      {/* Keyed so a rename elsewhere resets the uncontrolled input. */}
      <PageTitle
        key={title}
        pageId={pageId}
        title={title}
        maxLength={titleMaxLength}
        onEnter={() => editor.current?.startWriting()}
      />
      <BlockEditor ref={editor} pageId={pageId} initialBlocks={blocks} />
    </>
  )
}
