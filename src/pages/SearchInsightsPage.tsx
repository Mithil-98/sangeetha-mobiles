import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'
import { ErrorState } from '../components/ui/ErrorState'
import { searchDevTools } from '../config/devTools'
import { fetchSearchInsights } from '../services/searchService'
import { ApiError } from '../services/apiClient'
import { NotFoundPage } from './NotFoundPage'

const RANGES = [7, 30, 90] as const

/**
 * Development only: what people search for, from the anonymous search logs
 * (no names, accounts or IP addresses are stored). Hidden unless both the
 * frontend (VITE_SEARCH_DEV_TOOLS) and backend (SEARCH_DEV_TOOLS) flags are on.
 */
export function SearchInsightsPage() {
  if (!searchDevTools) return <NotFoundPage />
  return <Insights />
}

function Insights() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const insights = useQuery({
    queryKey: ['search-insights', days],
    queryFn: ({ signal }) => fetchSearchInsights(days, signal),
    staleTime: 30_000,
  })
  const data = insights.data
  const empty = data && data.searches === 0 && data.clicks === 0

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Search insights (dev)" />
      <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Development only</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Search insights</h1>
      <p className="mt-4 max-w-2xl text-ink-muted">
        From the anonymous search logs on this development database: the words searched, how many results they found,
        and which result position was opened. No personal data is stored.
      </p>

      <div role="radiogroup" aria-label="Time range" className="mt-6 inline-flex rounded-full border border-line bg-surface p-1 text-sm">
        {RANGES.map((range) => (
          <button
            key={range}
            type="button"
            role="radio"
            aria-checked={days === range}
            onClick={() => setDays(range)}
            className={`rounded-full px-4 py-1.5 transition duration-300 ease-premium ${
              days === range ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Last {range} days
          </button>
        ))}
      </div>

      {insights.isError ? (
        <div className="mt-10">
          <ErrorState
            title={insights.error instanceof ApiError && insights.error.status === 404 ? 'Insights are turned off' : undefined}
            message={
              insights.error instanceof ApiError && insights.error.status === 404
                ? 'Set SEARCH_DEV_TOOLS=true in backend/.env and restart the backend.'
                : undefined
            }
            onRetry={() => insights.refetch()}
          />
        </div>
      ) : insights.isPending ? (
        <p className="mt-10 text-ink-muted" aria-busy="true">
          Loading…
        </p>
      ) : empty ? (
        <div className="mt-10 rounded-3xl border border-line bg-surface px-6 py-16 text-center">
          <h2 className="text-xl font-semibold tracking-tight">No searches logged yet</h2>
          <p className="mx-auto mt-2 max-w-md text-ink-muted">
            Searches are logged when the results page opens, or when Enter is pressed in search. Try a few, then come back.
          </p>
        </div>
      ) : (
        data && (
          <>
            <dl className="mt-10 grid gap-4 sm:grid-cols-3">
              <Stat label="Searches" value={data.searches} />
              <Stat label="Found nothing" value={data.zero_result_searches} />
              <Stat label="Results opened" value={data.clicks} />
            </dl>
            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              <Panel title="Top searches" emptyText="No searches yet.">
                {data.top_searches.length > 0 && (
                  <Table
                    head={['Search', 'Times', 'Avg. results']}
                    rows={data.top_searches.map((row) => [row.query, row.count, row.avg_results])}
                  />
                )}
              </Panel>
              <Panel title="Searches that found nothing" emptyText="Every search found something.">
                {data.zero_result.length > 0 && (
                  <Table
                    head={['Search', 'Times', 'Last seen']}
                    rows={data.zero_result.map((row) => [row.query, row.count, new Date(row.last_seen).toLocaleString('en-IN')])}
                  />
                )}
              </Panel>
              <Panel title="Typo corrections" emptyText="No corrections yet.">
                {data.typo_corrections.length > 0 && (
                  <Table
                    head={['Typed', 'Read as', 'Times']}
                    rows={data.typo_corrections.map((row) => [row.query, row.corrected, row.count])}
                  />
                )}
              </Panel>
              <Panel title="Clicked positions" emptyText="No results opened yet.">
                {data.clicked_positions.length > 0 && <PositionBars rows={data.clicked_positions} />}
              </Panel>
            </div>
          </>
        )
      )}
    </Container>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-5">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value.toLocaleString('en-IN')}</dd>
    </div>
  )
}

function Panel({ title, emptyText, children }: { title: string; emptyText: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-5">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-4">{children || <p className="text-sm text-ink-muted">{emptyText}</p>}</div>
    </section>
  )
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line text-ink-muted">
            {head.map((cell, index) => (
              <th key={cell} scope="col" className={`py-2 font-medium ${index > 0 ? 'text-right' : ''}`}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join('|')} className="border-b border-line/60 last:border-0">
              {row.map((cell, index) => (
                <td key={index} className={`py-2 ${index > 0 ? 'text-right tabular-nums text-ink-muted' : 'break-words'}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** One bar per result position: how often it was opened. The numbers are shown too. */
function PositionBars({ rows }: { rows: { position: number; count: number }[] }) {
  const most = Math.max(...rows.map((row) => row.count), 1)
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  return (
    <ul className="space-y-2" aria-label="Results opened by position">
      {rows.map((row) => (
        <li
          key={row.position}
          title={`Position ${row.position}: opened ${row.count} ${row.count === 1 ? 'time' : 'times'} (${Math.round((row.count / total) * 100)}%)`}
          className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-3 text-sm"
        >
          <span className="text-ink-muted">Position {row.position}</span>
          <span className="h-2 rounded-full bg-canvas">
            <span className="block h-full rounded-full bg-ink/70" style={{ width: `${(row.count / most) * 100}%` }} />
          </span>
          <span className="text-right tabular-nums">{row.count}</span>
        </li>
      ))}
    </ul>
  )
}
