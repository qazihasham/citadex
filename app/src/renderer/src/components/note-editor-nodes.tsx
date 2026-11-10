import { InputRule, Node } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import type { ReactNode } from 'react'
import { Equation } from './Equation'

function CitationView({ node, extension }: NodeViewProps) {
  return <NodeViewWrapper as="span" contentEditable={false} className="inline">{extension.options.renderCitation(node.attrs.id)}</NodeViewWrapper>
}

export const NoteCitation = Node.create<{ renderCitation: (id: string) => ReactNode }>({
  name: 'noteCitation',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  addOptions: () => ({ renderCitation: () => null }),
  addAttributes: () => ({ id: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-citation-id]', getAttrs: element => ({ id: element.getAttribute('data-citation-id') }) }],
  renderHTML: ({ node }) => ['span', { 'data-citation-id': node.attrs.id }, `[[cite:${node.attrs.id}]]`],
  markdownTokenName: 'noteCitation',
  markdownTokenizer: {
    name: 'noteCitation',
    level: 'inline',
    start: source => source.indexOf('[[cite:'),
    tokenize: source => {
      const match = /^\[\[cite:([^\]\r\n]+)\]\]/.exec(source)
      if (match) return { type: 'noteCitation', raw: match[0], id: match[1] }
    },
  },
  parseMarkdown: token => ({ type: 'noteCitation', attrs: { id: token.id } }),
  renderMarkdown: node => `[[cite:${node.attrs?.id}]]`,
  addKeyboardShortcuts() {
    return {
      Backspace: () => {
        const { selection } = this.editor.state
        const before = selection.$from.nodeBefore
        if (!selection.empty || before?.type.name !== this.name) return false
        return this.editor.commands.deleteRange({ from: selection.from - before.nodeSize, to: selection.from })
      },
    }
  },
  addNodeView: () => ReactNodeViewRenderer(CitationView, { as: 'span' }),
})

function EquationView({ node }: NodeViewProps) {
  const block = node.type.name === 'noteBlockEquation'
  return <NodeViewWrapper as={block ? 'div' : 'span'} contentEditable={false}>
    <Equation latex={node.attrs.latex} display={block ? 'block' : 'inline'} />
  </NodeViewWrapper>
}

export const NoteInlineEquation = Node.create({
  name: 'noteInlineEquation',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ latex: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-equation]', getAttrs: element => ({ latex: element.getAttribute('data-equation') }) }],
  renderHTML: ({ node }) => ['span', { 'data-equation': node.attrs.latex }],
  markdownTokenizer: {
    name: 'noteInlineEquation',
    level: 'inline',
    start: source => source.indexOf('$'),
    tokenize: source => {
      const match = /^\$([^$\n]+)\$/.exec(source)
      if (match) return { type: 'noteInlineEquation', raw: match[0], latex: match[1] }
    },
  },
  parseMarkdown: token => ({ type: 'noteInlineEquation', attrs: { latex: token.latex } }),
  renderMarkdown: node => `$${node.attrs?.latex}$`,
  addInputRules() {
    return [new InputRule({
      find: /(?<!\$)\$([^$\n]+)\$$/,
      handler: ({ range, match, chain }) => {
        chain().deleteRange(range).insertContentAt(range.from, { type: this.name, attrs: { latex: match[1] } }).run()
      },
    })]
  },
  addNodeView: () => ReactNodeViewRenderer(EquationView, { as: 'span' }),
})

export const NoteBlockEquation = Node.create({
  name: 'noteBlockEquation',
  group: 'block',
  atom: true,
  addAttributes: () => ({ latex: { default: '' } }),
  parseHTML: () => [{ tag: 'div[data-equation]', getAttrs: element => ({ latex: element.getAttribute('data-equation') }) }],
  renderHTML: ({ node }) => ['div', { 'data-equation': node.attrs.latex }],
  markdownTokenizer: {
    name: 'noteBlockEquation',
    level: 'block',
    start: source => source.search(/^\$\$/m),
    tokenize: source => {
      const match = /^\$\$\n?([\s\S]+?)\n?\$\$(?:\n|$)/.exec(source)
      if (match) return { type: 'noteBlockEquation', raw: match[0], latex: match[1] }
    },
  },
  parseMarkdown: token => ({ type: 'noteBlockEquation', attrs: { latex: token.latex } }),
  renderMarkdown: node => `$$\n${node.attrs?.latex}\n$$`,
  addInputRules() {
    return [new InputRule({
      find: /^\$\$([^$]+)\$\$$/,
      handler: ({ range, match, chain }) => {
        chain().deleteRange(range).insertContentAt(range.from, { type: this.name, attrs: { latex: match[1] } }).run()
      },
    })]
  },
  addNodeView: () => ReactNodeViewRenderer(EquationView),
})
