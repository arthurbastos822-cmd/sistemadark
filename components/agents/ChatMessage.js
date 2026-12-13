'use client'

function inline(text) {
  const nodes = []
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|`[^`]+`)/g
  let last = 0
  let match
  let key = 0
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('**')) nodes.push(<b key={key++}>{token.slice(2, -2)}</b>)
    else if (token.startsWith('`')) nodes.push(<code key={key++}>{token.slice(1, -1)}</code>)
    else nodes.push(<em key={key++}>{token.slice(1, -1)}</em>)
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

export function MessageText({ content }) {
  const lines = String(content || '').split('\n')
  return (
    <>
      {lines.map((line, index) => (
        <span key={index}>{inline(line)}{index < lines.length - 1 ? <br /> : null}</span>
      ))}
    </>
  )
}
