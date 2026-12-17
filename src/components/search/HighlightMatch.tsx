import { Fragment } from 'react'

interface HighlightMatchProps {
  text: string
  query: string
}

/**
 * Shows the text with the part that matches what was typed in bold, the
 * way Spotlight does: typing "gal ul" highlights "Gal"axy S25 "Ul"tra.
 */
export function HighlightMatch({ text, query }: HighlightMatchProps) {
  const typed = query
    .toLowerCase()
    // "iphone16" counts as "iphone" and "16", like the server's matching
    .replace(/([a-z])(\d)|(\d)([a-z])/g, '$1$3 $2$4')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)

  if (typed.length === 0) return <>{text}</>

  return (
    <>
      {text.split(/(\s+)/).map((part, index) => {
        const match = typed.find((word) => part.toLowerCase().startsWith(word))
        if (!match) return <Fragment key={index}>{part}</Fragment>
        return (
          <Fragment key={index}>
            <mark className="bg-transparent font-semibold text-ink">{part.slice(0, match.length)}</mark>
            {part.slice(match.length)}
          </Fragment>
        )
      })}
    </>
  )
}
