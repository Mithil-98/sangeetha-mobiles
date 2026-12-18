import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  Barcode,
  Flame,
  Terminal,
  Check,
  Clock,
  CornerDownLeft,
  Eye,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Plus,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router'
import { getPlaceholderArt } from '../../config/placeholderArt'
import { useSession } from '../../hooks/useAccount'
import { useStores } from '../../hooks/useCatalogue'
import { markSpotlightSearch, usePopularSearches, useSearchSuggestions } from '../../hooks/useSearch'
import { useBarcodeSupport } from '../../hooks/useBarcodeSupport'
import { useSearchHistory } from '../../hooks/useSearchHistory'
import { useCompare } from '../../hooks/useCompare'
import type { CompareItem } from '../../store/compareStore'
import { useRecentlyViewed } from '../../hooks/useRecentlyViewed'
import type { SavedPhone } from '../../store/savedPhones'
import { useVisualSearch, type VisualState } from '../../hooks/useVisualSearch'
import { hasSeenVoiceNote, rememberVoiceNote, useVoiceSearch } from '../../hooks/useVoiceSearch'
import type { SearchSuggestions } from '../../types/search'
import { formatStorage, storeLabels, storesWithStock } from '../../utils/catalogueFilters'
import { trapFocus } from '../../utils/focusTrap'
import { formatPrice } from '../../utils/formatPrice'
import { easePremium } from '../../utils/motion'
import { tintedCanvas } from '../../utils/pageTint'
import { fullProductName } from '../../utils/productName'
import { PhoneVisual } from '../product/PhoneVisual'
import { QuickView } from '../product/QuickView'
import { HighlightMatch } from './HighlightMatch'
import { SmartNote, UnderstoodChips } from './UnderstoodChips'
import { canUseCamera } from '../../utils/phoneDetector'
import type { SlashCommand } from '../../utils/spotlight'
import { commandHref, ghostCompletion, matchingCommands, readXray, saveXray } from '../../utils/spotlight'
import { BarcodeScanner } from './BarcodeScanner'
import { ComboCards, InstantAnswerCards } from './SearchExtras'
import { SpotlightPreview } from './SpotlightPreview'
import { LensScanner } from './LensScanner'
import { PhotoButton, PhotoCard, ScanButton } from './VisualSearch'
import { ListeningBar, MicButton, VoiceLanguageChip, VoiceNote } from './VoiceSearch'
import { loadVoiceLanguage, saveVoiceLanguage, type VoiceLanguage } from '../../utils/voiceLanguage'
import { productPath } from '../../utils/productPath'

interface SearchOverlayProps {
  open: boolean
  onClose: () => void
}

/** The Spotlight-style search: a dialog with a search box and live suggestions. */
export function SearchOverlay({ open, onClose }: SearchOverlayProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  // Desktop: wider, with a preview column, while a phone is highlighted.
  const [wide, setWide] = useState(false)

  useEffect(() => {
    if (!open) return
    // What had focus before search opened (never something inside search
    // itself, which can happen when the effect runs again).
    const focused = document.activeElement as HTMLElement | null
    const previouslyFocused = focused && !panelRef.current?.contains(focused) ? focused : null
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      // Already handled inside, e.g. Tab accepting a typeahead completion
      if (event.defaultPrevented) return
      if (event.key === 'Escape') onClose()
      else if (event.key === 'Tab' && panelRef.current) trapFocus(event, panelRef.current)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKeyDown)
      // Back to where the customer was: the button that opened search, or the
      // header's search button when it was opened with Ctrl+K or "/".
      const target =
        previouslyFocused?.isConnected && previouslyFocused !== document.body
          ? previouslyFocused
          : document.querySelector<HTMLElement>('[data-search-trigger]')
      target?.focus()
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="search-backdrop"
            aria-hidden="true"
            className="fixed inset-0 z-[60] bg-ink/20"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />
          {/* Phones: full screen. Larger screens: a panel near the top, like Spotlight. */}
          <div className="pointer-events-none fixed inset-0 z-[60] flex justify-center sm:items-start sm:px-6 sm:pt-[10vh]">
            <motion.div
              key="search-panel"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Search"
              className={`glass-panel pointer-events-auto flex size-full flex-col overflow-hidden font-ui transition-[max-width] duration-300 ease-premium sm:h-auto sm:max-h-[min(42rem,82vh)] sm:max-w-2xl sm:rounded-[2rem] ${
                wide ? 'lg:max-w-4xl' : ''
              }`}
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.28, ease: easePremium }}
            >
              <SearchPanel onClose={onClose} onWideChange={setWide} />
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}

type Option =
  | { kind: 'all'; id: string; href: string; query: string }
  | { kind: 'example'; id: string; query: string }
  | { kind: 'recent'; id: string; query: string }
  | { kind: 'clear-history'; id: string }
  | { kind: 'visual-all'; id: string; href: string; colours: string[] }
  | {
      kind: 'product'
      id: string
      href: string
      product: SearchSuggestions['products'][number]
      /** The colour to open on (colour searches) */
      colour?: string
      /** Offered because nothing matched the search */
      recommended?: boolean
    }
  | { kind: 'viewed'; id: string; href: string; phone: SavedPhone }
  | { kind: 'compare'; id: string; href: string; chosen: CompareItem[] }
  | { kind: 'brand'; id: string; href: string; name: string; productCount: number; accessoryCount: number }
  | { kind: 'category'; id: string; href: string; name: string; productCount: number; accessoryCount: number }
  | { kind: 'command'; id: string; command: SlashCommand }
  | { kind: 'popular'; id: string; query: string }

// Hand-picked examples of smart search, shown before anything is typed.
// Each one finds real phones in the catalogue. Not a "popular" list.
const TRY_SEARCHING = [
  'Samsung under ₹1,30,000',
  '256GB iPhone in Hyderabad',
  'Cheapest black phone',
  'Phones between ₹70,000 and ₹1,00,000',
]

const QUICK_ACTION =
  'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/70 px-3.5 py-2 text-[14px] font-medium whitespace-nowrap text-ink ring-1 ring-black/10 transition active:scale-95'

const ASKS_TO_COMPARE = /^\s*(compare|comparison|vs\.?|versus)\b/i

// Recently viewed phones offered before anything is typed.
const VIEWED_SHOWN = 3

/** The phone an option can show in quick view, if any. */
function quickViewOf(option: Option | undefined): { slug: string; colour?: string } | null {
  if (option?.kind === 'product') return { slug: option.product.slug, colour: option.colour }
  if (option?.kind === 'viewed') return { slug: option.phone.slug }
  return null
}

// Category pages that exist on the site. Others aren't offered as links.
const CATEGORY_PAGES: Record<string, string> = {
  smartphones: '/smartphones',
  chargers: '/accessories?type=chargers',
  audio: '/accessories?type=audio',
  cases: '/accessories?type=cases',
  'screen-protectors': '/accessories?type=screen-protectors',
  'power-banks': '/accessories?type=power-banks',
  cables: '/accessories?type=cables',
}

function toOptions(
  data: SearchSuggestions | undefined,
  idPrefix: string,
  typed: string,
  recent: string[],
  viewed: SavedPhone[] = [],
  chosen: CompareItem[] = [],
  popular: string[] = [],
): Option[] {
  // "/compare", "/wishlist" (and "/xray" for developers): commands only.
  if (typed.startsWith('/')) {
    return matchingCommands(typed).map((command): Option => ({ kind: 'command', id: `${idPrefix}-cmd-${command.id}`, command }))
  }
  const compare: Option = { kind: 'compare', id: `${idPrefix}-compare`, href: '/compare', chosen }
  // Typed something: first, open the full results page for exactly that (Enter).
  // Nothing typed yet: recent searches, then the hand-picked examples.
  const all: Option[] = typed
    ? [
        { kind: 'all', id: `${idPrefix}-all`, href: `/search?q=${encodeURIComponent(typed)}`, query: typed },
        // "compare", "comparison", "vs": offer the compare page
        ...(ASKS_TO_COMPARE.test(typed) ? [compare] : []),
      ]
    : [
        ...recent.map((query, index): Option => ({ kind: 'recent', id: `${idPrefix}-recent-${index}`, query })),
        ...(recent.length ? [{ kind: 'clear-history', id: `${idPrefix}-clear-history` } as Option] : []),
        ...(chosen.length ? [compare] : []),
        ...viewed.slice(0, VIEWED_SHOWN).map(
          (phone): Option => ({
            kind: 'viewed',
            id: `${idPrefix}-viewed-${phone.slug}`,
            href: `${productPath(phone.slug)}`,
            phone,
          }),
        ),
        // Real popular searches from the anonymous logs (none until there are enough)
        ...popular
          .filter((query) => !recent.some((item) => item.toLowerCase() === query.toLowerCase()))
          .slice(0, 4)
          .map((query, index): Option => ({ kind: 'popular', id: `${idPrefix}-popular-${index}`, query })),
        ...TRY_SEARCHING.filter((example) => !recent.some((query) => query.toLowerCase() === example.toLowerCase())).map(
          (example, index): Option => ({ kind: 'example', id: `${idPrefix}-try-${index}`, query: example }),
        ),
      ]
  if (!data) return all
  return [
    ...all,
    ...data.products.map(
      (product): Option => ({
        kind: 'product',
        id: `${idPrefix}-product-${product.slug}`,
        href: `${productPath(product.slug)}`,
        product,
      }),
    ),
    ...(data.recommended ?? []).map(
      (product): Option => ({
        kind: 'product',
        id: `${idPrefix}-recommended-${product.slug}`,
        href: `${productPath(product.slug)}`,
        product,
        recommended: true,
      }),
    ),
    ...data.brands.map(
      (brand): Option => ({
        kind: 'brand',
        id: `${idPrefix}-brand-${brand.name.toLowerCase()}`,
        href: `${brand.productCount > 0 ? '/smartphones' : '/accessories'}?brand=${encodeURIComponent(brand.name)}`,
        name: brand.name,
        productCount: brand.productCount,
        accessoryCount: brand.accessoryCount ?? 0,
      }),
    ),
    ...data.categories
      .filter((category) => CATEGORY_PAGES[category.slug])
      .map(
        (category): Option => ({
          kind: 'category',
          id: `${idPrefix}-category-${category.slug}`,
          href: CATEGORY_PAGES[category.slug],
          name: category.name,
          productCount: category.slug === 'smartphones' ? category.productCount : 0,
          accessoryCount: category.slug === 'smartphones' ? 0 : category.productCount,
        }),
      ),
  ]
}

/** Options for a photo search: all phones in the matched colours, then each phone. */
function visualOptions(state: VisualState, idPrefix: string, labels: Map<number, string>): Option[] {
  if (state.status !== 'done' || state.matches.length === 0) return []
  const colours = state.matches.map((match) => match.name)
  return [
    {
      kind: 'visual-all',
      id: `${idPrefix}-visual-all`,
      href: `/smartphones?colour=${encodeURIComponent(colours.join(','))}`,
      colours,
    },
    ...state.products.slice(0, 6).map(({ product, variants }): Option => {
      const cheapest = variants.reduce((low, variant) => (variant.price < low.price ? variant : low))
      const hexes = [...new Set(variants.map((variant) => variant.colorHex).filter((hex): hex is string => !!hex))]
      return {
        kind: 'product',
        id: `${idPrefix}-visual-${product.slug}`,
        // Open the phone in the matching colour.
        href: `${productPath(product.slug)}?colour=${encodeURIComponent(cheapest.colorName ?? '')}`,
        colour: cheapest.colorName ?? undefined,
        product: {
          slug: product.slug,
          brand: product.brand,
          name: product.name,
          categorySlug: product.categorySlug,
          fromPrice: cheapest.price,
          fromMrp: cheapest.mrp,
          colours: hexes.slice(0, 5),
          colourCount: hexes.length,
          storageOptions: [...new Set(variants.map((v) => v.storageGb).filter((gb): gb is number => gb !== null))].sort(
            (a, b) => a - b,
          ),
          storeCities: storesWithStock(variants, labels),
        },
      }
    }),
  ]
}

const phones = (count: number) => `${count} ${count === 1 ? 'phone' : 'phones'}`

/** The search box and the suggestions. Mounted fresh each time search opens. */
function SearchPanel({ onClose, onWideChange }: { onClose: () => void; onWideChange: (wide: boolean) => void }) {
  const navigate = useNavigate()
  const idPrefix = useId().replace(/:/g, '')
  const listboxId = `${idPrefix}-listbox`
  const inputRef = useRef<HTMLInputElement>(null)

  const { customer } = useSession()
  const firstName = customer?.fullName.trim().split(/\s+/)[0]
  const [query, setQuery] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const suggestions = useSearchSuggestions(query, true)
  const history = useSearchHistory()
  const viewed = useRecentlyViewed()
  const compare = useCompare()
  const popular = usePopularSearches(true)
  const popularQueries = (popular.data ?? []).map((item) => item.query)
  // Dev only: X-ray shows how results are ranked (turned on with /xray)
  const [xray, setXray] = useState(readXray)
  // Barcode and QR scanning, only where the browser can do it on the device
  const barcodeFormats = useBarcodeSupport()
  const [barcodeOpen, setBarcodeOpen] = useState(false)
  // Said aloud after removing or clearing recent searches.
  const [historyMessage, setHistoryMessage] = useState('')

  // Voice search. The words heard so far fill the box as they arrive; if
  // nothing is heard, the box goes back to what was there before.
  const queryBeforeVoice = useRef('')
  const [showVoiceNote, setShowVoiceNote] = useState(false)
  // The language to listen in (English, Hindi or Telugu), kept on this device.
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(loadVoiceLanguage)
  // The exact words heard, shown with how search read them.
  const [heard, setHeard] = useState<string | null>(null)
  const voice = useVoiceSearch({
    lang: voiceLanguage,
    onInterim: (text) => {
      setQuery(text)
      setActiveId(null)
    },
    onFinal: (text) => {
      setQuery(text || queryBeforeVoice.current)
      setHeard(text || null)
      setActiveId(null)
      inputRef.current?.focus()
    },
  })
  const changeVoiceLanguage = (language: VoiceLanguage) => {
    setVoiceLanguage(language)
    saveVoiceLanguage(language)
    // Switching while listening starts again in the new language.
    if (voice.listening) {
      voice.stop()
      window.setTimeout(() => startListeningIn(language), 250)
    }
  }
  const startListeningIn = (language: VoiceLanguage) => {
    queryBeforeVoice.current = query
    setHistoryMessage('')
    setHeard(null)
    voice.start(language)
    inputRef.current?.focus()
  }
  const startListening = () => startListeningIn(voiceLanguage)
  const toggleVoice = () => {
    if (voice.listening) voice.stop()
    else if (hasSeenVoiceNote()) startListening()
    else setShowVoiceNote(true)
  }

  // Esc stops listening (or closes the voice note) before it closes search.
  const listening = voice.listening
  useEffect(() => {
    if (!listening && !showVoiceNote) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      if (listening) voice.cancel()
      setShowVoiceNote(false)
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [listening, showVoiceNote, voice])

  // Visual search: a photo's colours instead of typed words.
  const visual = useVisualSearch()
  const stores = useStores()
  const fileRef = useRef<HTMLInputElement>(null)
  const [lensOpen, setLensOpen] = useState(false)
  const [cameraAvailable] = useState(canUseCamera)
  const openLens = () => {
    if (voice.listening) voice.stop()
    setLensOpen(true)
  }
  // Quick view: a phone's essentials over the search, without leaving it.
  const [quickView, setQuickView] = useState<{ slug: string; colour?: string } | null>(null)

  // Dropping a picture onto the search panel searches by its colours too.
  const { analyse } = visual
  useEffect(() => {
    const dialog = inputRef.current?.closest<HTMLElement>('[role=dialog]')
    if (!dialog) return
    const onDragOver = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }
    const onDrop = (event: DragEvent) => {
      const file = [...(event.dataTransfer?.files ?? [])].find((item) => item.type.startsWith('image/'))
      if (!file) return
      event.preventDefault()
      setQuery('')
      setActiveId(null)
      void analyse(file)
    }
    dialog.addEventListener('dragover', onDragOver)
    dialog.addEventListener('drop', onDrop)
    return () => {
      dialog.removeEventListener('dragover', onDragOver)
      dialog.removeEventListener('drop', onDrop)
    }
  }, [analyse])

  const options = visual.active
    ? visualOptions(visual.state, idPrefix, storeLabels(stores.data ?? []))
    : toOptions(suggestions.data, idPrefix, query.trim(), history.searches, viewed.items, compare.items, popularQueries)
  // The highlighted option: the one chosen with the arrows or mouse, else the first.
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.id === activeId),
  )
  const active = options[activeIndex]
  const shownQuery = suggestions.data?.query ?? ''
  const hasQuery = shownQuery.length > 0
  // "samsng" -> results for "Samsung": highlight and announce the correction.
  const correctedQuery = suggestions.data?.correctedQuery ?? null
  const matchedQuery = correctedQuery ?? shownQuery

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // The highlighted phone; on "See all results", the best match.
  const firstProduct = options.find((option): option is Extract<Option, { kind: 'product' }> => option.kind === 'product')
  const previewed = active?.kind === 'product' ? active : active?.kind === 'all' ? (firstProduct ?? null) : null
  useEffect(() => {
    onWideChange(Boolean(previewed))
  }, [previewed, onWideChange])
  useEffect(() => () => onWideChange(false), [onWideChange])

  // Ghost typeahead: the rest of a likely search, accepted with → (or Tab).
  const ghost = visual.active
    ? null
    : ghostCompletion(query, [
        ...history.searches,
        ...popularQueries,
        ...(suggestions.data && suggestions.settledQuery === query.trim()
          ? [
              ...suggestions.data.products.map((product) => fullProductName(product.brand, product.name)),
              ...suggestions.data.products.map((product) => product.name),
              ...suggestions.data.brands.map((brand) => brand.name),
            ]
          : []),
      ])

  // Keep the highlighted option in view when moving with the arrow keys.
  useEffect(() => {
    if (!active) return
    document.getElementById(active.id)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  // Put new text in the search box, e.g. an example or a search with a chip removed.
  const searchFor = (text: string) => {
    setQuery(text)
    setActiveId(null)
    inputRef.current?.focus()
  }

  const go = (option: Option | undefined) => {
    if (!option) return
    if (option.kind === 'example') {
      searchFor(option.query)
      return
    }
    if (option.kind === 'visual-all') {
      onClose()
      navigate(option.href)
      return
    }
    if (option.kind === 'clear-history') {
      history.clear()
      setActiveId(null)
      setHistoryMessage('Recent searches cleared.')
      inputRef.current?.focus()
      return
    }
    if (option.kind === 'command') {
      if (option.command.id === 'xray') {
        saveXray(!xray)
        setXray(!xray)
        setQuery('')
        setActiveId(null)
        setHistoryMessage(xray ? 'X-ray off.' : 'X-ray on: results will show how they are ranked.')
        inputRef.current?.focus()
        return
      }
      onClose()
      navigate(commandHref(option.command, query))
      return
    }
    if (option.kind === 'recent' || option.kind === 'popular') {
      history.remember(option.query) // moves it to the top
      markSpotlightSearch(option.query)
      onClose()
      navigate(`/search?q=${encodeURIComponent(option.query)}${xray ? '&xray=1' : ''}`)
      return
    }
    if (option.kind === 'all') {
      history.remember(query)
      markSpotlightSearch(option.query)
      onClose()
      navigate(`${option.href}${xray ? '&xray=1' : ''}`)
      return
    }
    // Remember what was typed, whether it led to the results page or a phone.
    history.remember(query)
    onClose()
    navigate(option.href)
  }

  const removeRecent = (option: Extract<Option, { kind: 'recent' }>) => {
    history.forget(option.query)
    // Keep the highlight in the same place. Recent searches are numbered by
    // position, so the next one takes over this one's id.
    const index = options.findIndex((other) => other.id === option.id)
    if (options[index + 1]?.kind === 'recent') setActiveId(option.id)
    else if (index > 0 && options[index - 1].kind === 'recent') setActiveId(options[index - 1].id)
    else setActiveId(options.find((other) => other.kind === 'example')?.id ?? null)
    setHistoryMessage(`Removed ${option.query} from recent searches.`)
    inputRef.current?.focus()
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    const atEnd =
      event.currentTarget.selectionStart === event.currentTarget.value.length &&
      event.currentTarget.selectionEnd === event.currentTarget.value.length
    // → (or Tab) at the end of the text takes the ghost completion. Without
    // one, Tab moves focus as usual and stays inside the search panel.
    // With a phone highlighted, → keeps opening its quick view instead.
    const ghostKey = event.key === 'ArrowRight' ? !quickViewOf(active) : event.key === 'Tab' && !event.shiftKey
    if (ghost && atEnd && ghostKey) {
      event.preventDefault()
      setQuery(ghost)
      setActiveId(null)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (options.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActiveId(options[(activeIndex + step + options.length) % options.length].id)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      go(active)
    } else if (
      event.key === 'ArrowRight' &&
      quickViewOf(active) &&
      // Only at the end of the text, so the arrow still moves the cursor in the box.
      event.currentTarget.selectionStart === event.currentTarget.value.length &&
      event.currentTarget.selectionEnd === event.currentTarget.value.length
    ) {
      event.preventDefault()
      setQuickView(quickViewOf(active))
    } else if (event.key === 'Delete' && active?.kind === 'recent') {
      // Delete (or Shift+Delete, as in browser address bars) removes a recent search.
      event.preventDefault()
      removeRecent(active)
    }
  }

  const understood = suggestions.data?.understood ?? []
  const note = suggestions.data?.note ?? null
  const isSmart = understood.length > 0 || Boolean(note)
  const seeAll = options.filter((option) => option.kind === 'all')
  const examples = options.filter((option) => option.kind === 'example')
  const recents = options.filter((option) => option.kind === 'recent' || option.kind === 'clear-history')
  const products = options.filter((option) => option.kind === 'product' && !option.recommended)
  const recommended = options.filter((option) => option.kind === 'product' && option.recommended)
  const relaxations = suggestions.data?.relaxations ?? []
  // The first letters typed, before any suggestions for them have arrived.
  const firstLoad = query.trim() !== '' && !hasQuery && !suggestions.isError
  // Typed something and nothing matched (phones may still be recommended).
  const instantAnswers = suggestions.data?.instantAnswers ?? []
  const combos = suggestions.data?.combos ?? []
  const noMatches =
    hasQuery && seeAll.length + recommended.length === options.length && !combos.length && !instantAnswers.length
  const viewedOptions = options.filter((option) => option.kind === 'viewed')
  const compareOptions = options.filter((option) => option.kind === 'compare')
  const brands = options.filter((option) => option.kind === 'brand')
  const categories = options.filter((option) => option.kind === 'category')
  const commands = options.filter((option) => option.kind === 'command')
  const popularOptions = options.filter((option) => option.kind === 'popular')
  const busy = suggestions.isFetching || suggestions.isTyping

  // What screen readers hear after each change, most important first.
  const announce = (): string => {
    if (voice.listening) return 'Listening. Speak now.'
    if (voice.error) return voice.error
    if (visual.active) {
      const state = visual.state
      if (state.status === 'reading') return 'Finding the colours in your photo.'
      if (state.status === 'error') return state.message
      if (state.status === 'done' && !visual.catalogueLoading) {
        if (state.matches.length === 0) return 'No phone colours look like this photo.'
        const count = state.products.length
        return `Closest phone colours: ${state.matches.map((match) => match.name).join(', ')}. ${count} ${
          count === 1 ? 'phone' : 'phones'
        }. Use the up and down arrows to choose.`
      }
      return ''
    }
    if (historyMessage) return historyMessage
    if (suggestions.isError) return "Search isn't available right now."
    if (!suggestions.data || suggestions.isTyping) return ''
    if (noMatches) {
      const noMatch = understood.length ? 'No phones match all of that.' : `No matches for ${shownQuery}.`
      return [
        noMatch,
        note,
        relaxations.length > 0 &&
          `Try without ${relaxations.map((r) => `${r.label}, ${r.count} ${r.count === 1 ? 'phone' : 'phones'}`).join('; or without ')}.`,
        recommended.length > 0 &&
          `${recommended.length} suggested ${recommended.length === 1 ? 'phone' : 'phones'}: ${suggestions.data?.recommendedReason}. Use the up and down arrows to choose.`,
      ]
        .filter(Boolean)
        .join(' ')
    }
    const count = options.length - (hasQuery ? 1 : 0)
    return [
      correctedQuery && `Showing results for ${correctedQuery}.`,
      understood.length > 0 && `Understood: ${understood.map((part) => part.label).join(', ')}.`,
      note,
      `${count} ${count === 1 ? 'suggestion' : 'suggestions'}. Use the up and down arrows to choose.`,
    ]
      .filter(Boolean)
      .join(' ')
  }
  const announcement = announce()

  const renderOption = (option: Option, index: number) => {
    const isActive = option.id === active?.id
    return (
      <motion.div
        key={option.id}
        id={option.id}
        role="option"
        aria-selected={isActive}
        onMouseMove={() => option.id !== activeId && setActiveId(option.id)}
        onClick={() => go(option)}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: easePremium, delay: Math.min(index, 8) * 0.02 }}
        className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-150 ${
          isActive ? 'bg-black/[0.06]' : ''
        }`}
      >
        <OptionContent option={option} query={matchedQuery} />
        {option.kind === 'recent' && (
          // For mouse and touch. Keyboard users press Delete (said in the option).
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={(event) => {
              event.stopPropagation()
              removeRecent(option)
            }}
            className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-black/[0.07] hover:text-ink ${
              isActive ? 'opacity-100' : 'opacity-100 sm:opacity-0'
            }`}
          >
            <X className="size-4" strokeWidth={2} />
          </button>
        )}
        {option.kind === 'product' && (
          // For mouse, on larger screens. On phones (and by keyboard), compare from quick view.
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            title={compare.has(option.product.slug) ? 'Remove from compare' : 'Compare'}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation()
              const colour = option.product.colours[0] ?? null
              compare.toggle({
                slug: option.product.slug,
                brand: option.product.brand,
                name: option.product.name,
                colorHex: colour,
              })
            }}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ring-1 transition max-sm:hidden ${
              compare.has(option.product.slug)
                ? 'bg-ink text-canvas ring-ink opacity-100'
                : `text-ink-muted ring-black/10 hover:bg-white hover:text-ink ${isActive ? 'bg-white/70 opacity-100' : 'opacity-0'}`
            }`}
          >
            {compare.has(option.product.slug) ? (
              <Check className="size-3.5" strokeWidth={2} />
            ) : (
              <Plus className="size-3.5" strokeWidth={2} />
            )}
            {compare.has(option.product.slug) ? 'Comparing' : 'Compare'}
          </button>
        )}
        {quickViewOf(option) && (
          // For mouse and touch. Keyboard users press the right arrow (said in the option).
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            title="Quick view"
            // Keeps the focus in the search box
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation()
              setQuickView(quickViewOf(option))
            }}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink-muted ring-1 ring-black/10 transition hover:bg-white hover:text-ink ${
              isActive ? 'bg-white/70 opacity-100' : 'opacity-100 sm:opacity-0'
            }`}
          >
            <Eye className="size-3.5" strokeWidth={2} />
            <span className="max-sm:hidden">Quick view</span>
          </button>
        )}
        <CornerDownLeft
          aria-hidden="true"
          className={`size-4 shrink-0 text-ink-subtle max-sm:hidden ${isActive ? 'opacity-100' : 'opacity-0'}`}
          strokeWidth={1.75}
        />
      </motion.div>
    )
  }

  const group = (key: string, label: string, items: Option[], offset: number) =>
    items.length > 0 && (
      <div role="group" aria-labelledby={`${idPrefix}-group-${key}`} className="py-2">
        <p
          id={`${idPrefix}-group-${key}`}
          role="presentation"
          className="px-3 pt-1 pb-2 text-xs font-medium tracking-wide text-ink-muted uppercase"
        >
          {label}
        </p>
        {items.map((option, index) => renderOption(option, offset + index))}
      </div>
    )

  return (
    <>
      {/* Heading, shown until the customer starts typing */}
      <AnimatePresence initial={false}>
        {!query && !visual.active && (
          <motion.div
            key="search-heading"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: easePremium }}
            className="shrink-0 overflow-hidden"
          >
            <h2 className="px-5 pt-6 font-sans text-2xl font-semibold tracking-tight text-ink sm:px-6 sm:pt-7 sm:text-3xl">
              What are you looking for{firstName ? <>, {firstName}</> : null}?
            </h2>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search field */}
      <div className="flex shrink-0 items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-black/[0.06] px-3.5 sm:h-14 sm:px-4">
          {busy && hasQuery ? (
            <Loader2 aria-hidden="true" className="size-5 shrink-0 animate-spin text-ink-muted" />
          ) : (
            <Search aria-hidden="true" className="size-5 shrink-0 text-ink-muted" strokeWidth={1.75} />
          )}
          <div className="relative flex min-w-0 flex-1 items-center">
          {ghost && (
            // The completion, drawn behind the text box: the typed part is
            // invisible (the box shows it), the rest is pale.
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden text-[17px] whitespace-pre sm:text-lg"
            >
              <span className="invisible">{query}</span>
              <span className="text-ink-subtle">{ghost.slice(query.length)}</span>
            </div>
          )}
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-describedby={ghost ? `${idPrefix}-ghost` : undefined}
            aria-label="Search phones, brands and categories"
            aria-expanded={options.length > 0}
            aria-controls={listboxId}
            aria-activedescendant={active?.id}
            aria-autocomplete="list"
            value={query}
            onPaste={(event) => {
              // Pasting a picture searches by its colours.
              const file = [...event.clipboardData.files].find((item) => item.type.startsWith('image/'))
              if (file) {
                event.preventDefault()
                setQuery('')
                setActiveId(null)
                void visual.analyse(file)
              }
            }}
            onChange={(event) => {
              voice.dismissNotice()
              if (visual.active) visual.clear()
              setQuery(event.target.value)
              setActiveId(null)
              setHistoryMessage('')
            }}
            onKeyDown={handleKeyDown}
            placeholder={voice.listening ? 'Listening…' : 'Search phones'}
            inputMode="search"
            enterKeyHint="go"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={100}
            className="relative w-full min-w-0 bg-transparent text-[17px] text-ink outline-none placeholder:text-ink-muted sm:text-lg"
          />
          {ghost && (
            <span id={`${idPrefix}-ghost`} className="sr-only">
              Suggestion: {ghost}. Press the right arrow or Tab to accept.
            </span>
          )}
          </div>
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setActiveId(null)
                inputRef.current?.focus()
              }}
              aria-label="Clear search"
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-ink/25 text-white transition hover:bg-ink/40"
            >
              <X className="size-3.5" strokeWidth={2.5} />
            </button>
          )}
          {/* Only in browsers that can turn speech into text */}
          {voice.supported && (
            <VoiceLanguageChip value={voiceLanguage} onChange={changeVoiceLanguage} className="max-sm:hidden" />
          )}
          {voice.supported && <MicButton listening={voice.listening} onClick={toggleVoice} />}
          {/* On phones these sit under the box, with words, to leave room for typing. */}
          <div className="flex items-center gap-2.5 max-sm:hidden">
            {cameraAvailable && <ScanButton onClick={openLens} />}
            {barcodeFormats && barcodeFormats.length > 0 && (
              <button
                type="button"
                onClick={() => setBarcodeOpen(true)}
                aria-label="Scan a barcode or QR code"
                title="Scan a barcode or QR code"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-black/[0.06] hover:text-ink"
              >
                <Barcode className="size-[18px]" strokeWidth={1.75} />
              </button>
            )}
            <PhotoButton onClick={() => fileRef.current?.click()} />
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = '' // so the same photo can be chosen again
              if (!file) return
              if (voice.listening) voice.stop()
              setQuery('')
              setActiveId(null)
              void visual.analyse(file)
              inputRef.current?.focus()
            }}
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 text-[15px] font-medium text-ink transition hover:text-ink-muted sm:hidden"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="shrink-0 rounded-lg border border-black/10 px-2 py-1 text-xs font-medium text-ink-muted transition hover:border-ink hover:text-ink max-sm:hidden"
        >
          esc
        </button>
      </div>

      {/* Phones: camera, photo and compare as labelled buttons under the box */}
      {!query && !visual.active && !voice.listening && (
        <div className="flex shrink-0 flex-wrap gap-2 px-4 pb-2 sm:hidden">
          {cameraAvailable && (
            <button type="button" onClick={openLens} aria-label="Scan a phone with the camera" className={QUICK_ACTION}>
              <ScanLine aria-hidden="true" className="size-4" strokeWidth={1.75} />
              Scan
            </button>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Search by photo colour"
            className={QUICK_ACTION}
          >
            <ImagePlus aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Photo
          </button>
          {barcodeFormats && barcodeFormats.length > 0 && (
            <button type="button" onClick={() => setBarcodeOpen(true)} aria-label="Scan a barcode or QR code" className={QUICK_ACTION}>
              <Barcode aria-hidden="true" className="size-4" strokeWidth={1.75} />
              Code
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose()
              navigate('/compare')
            }}
            className={QUICK_ACTION}
          >
            <ArrowLeftRight aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Compare{compare.items.length ? ` (${compare.items.length})` : ''}
          </button>
        </div>
      )}

      <AnimatePresence>
        {quickView && (
          <QuickView
            key={quickView.slug}
            slug={quickView.slug}
            colour={quickView.colour}
            onClose={() => {
              setQuickView(null)
              inputRef.current?.focus()
            }}
            onLeave={onClose}
          />
        )}
      </AnimatePresence>
      {lensOpen && (
        <LensScanner
          onClose={() => {
            setLensOpen(false)
            inputRef.current?.focus()
          }}
          onCapture={(pixels, previewUrl, phoneFound) => {
            setLensOpen(false)
            setQuery('')
            setActiveId(null)
            visual.analysePixels(pixels, previewUrl, phoneFound)
            inputRef.current?.focus()
          }}
        />
      )}
      {barcodeOpen && barcodeFormats && (
        <BarcodeScanner
          formats={barcodeFormats}
          onClose={() => {
            setBarcodeOpen(false)
            inputRef.current?.focus()
          }}
          onDetect={(value) => {
            setBarcodeOpen(false)
            setQuery(value)
            setActiveId(null)
            inputRef.current?.focus()
          }}
        />
      )}
      {showVoiceNote && (
        <VoiceNote
          onAccept={() => {
            rememberVoiceNote()
            setShowVoiceNote(false)
            startListening()
          }}
          onDecline={() => {
            setShowVoiceNote(false)
            inputRef.current?.focus()
          }}
        />
      )}
      {voice.listening && <ListeningBar language={voiceLanguage} onLanguage={changeVoiceLanguage} />}
      {voice.status === 'error' && voice.error && (
        <p role="alert" className="mx-5 mb-3 rounded-xl bg-white/55 px-3 py-2 text-sm text-ink ring-1 ring-black/[0.06] sm:mx-6">
          {voice.error}
        </p>
      )}
      {voice.status === 'idle' && voice.notice && (
        <p role="status" className="mx-5 mb-3 text-sm text-ink-muted sm:mx-6">
          {voice.notice}
        </p>
      )}

      {xray && (
        <p className="mx-5 mb-2 inline-flex items-center gap-1.5 self-start rounded-full bg-black/[0.06] px-3 py-1 font-mono text-xs text-ink-muted sm:mx-6">
          <Activity aria-hidden="true" className="size-3.5" /> X-ray on · type /xray to turn off
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="flex min-h-0 flex-1">
      {/* Suggestions */}
      <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2 sm:px-3">
        {visual.state.status !== 'idle' && (
          <div className="px-1 pt-1">
            <PhotoCard
              state={visual.state}
              catalogueLoading={visual.catalogueLoading}
              catalogueError={visual.catalogueError}
              onRetry={visual.retryCatalogue}
              onClear={() => {
                visual.clear()
                inputRef.current?.focus()
              }}
            />
            <div id={listboxId} role="listbox" aria-label="Phones in matching colours">
              {options
                .filter((option) => option.kind === 'visual-all')
                .map((option) => (
                  <div key={option.id} className="pt-2">
                    {renderOption(option, 0)}
                  </div>
                ))}
              {group(
                'visual',
                'Phones in matching colours',
                options.filter((option) => option.kind === 'product'),
                1,
              )}
            </div>
          </div>
        )}
        {/* What smart search understood, e.g. "Samsung" · "Under ₹1,30,000" */}
        {!visual.active && hasQuery && isSmart && !suggestions.isError && (
          <div className="px-3 pt-1 pb-2">
            <UnderstoodChips parts={understood} onRemove={searchFor} tone="glass" />
            <SmartNote note={note} className={understood.length ? 'mt-3' : ''} />
          </div>
        )}
        {!visual.active && hasQuery && !busy && (instantAnswers.length > 0 || combos.length > 0) && (
          <div className="space-y-3 px-1 pt-1 pb-2">
            <InstantAnswerCards answers={instantAnswers.slice(0, 2)} tone="glass" onNavigate={onClose} />
            {combos.length > 0 && (
              <>
                <p className="px-2 text-xs font-medium tracking-wide text-ink-muted uppercase">
                  Sets of {suggestions.data?.comboSize} within {formatPrice(suggestions.data?.comboBudget ?? 0)}
                </p>
                <ComboCards
                  combos={combos.slice(0, 2)}
                  budget={suggestions.data?.comboBudget ?? null}
                  compact
                  onNavigate={onClose}
                />
              </>
            )}
          </div>
        )}
        {visual.active ? null : firstLoad ? (
          <SuggestionSkeleton />
        ) : suggestions.isError ? (
          <div className="px-4 py-12 text-center">
            <p className="font-medium">Search isn't available right now</p>
            <button
              type="button"
              onClick={() => suggestions.refetch()}
              className="mt-3 text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
            >
              Try again
            </button>
          </div>
        ) : noMatches && !busy ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
            <div className="px-4 pt-8 pb-4 text-center">
              <p className="font-medium break-words">
                {understood.length ? 'No phones match all of that' : <>No matches for “{shownQuery}”</>}
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                {relaxations.length
                  ? 'These would find phones:'
                  : understood.length
                    ? 'Try removing one of the parts above.'
                    : 'Try a brand or model name, like Galaxy or iPhone.'}
              </p>
              {relaxations.length > 0 && (
                <ul className="mt-3 flex flex-wrap justify-center gap-2">
                  {relaxations.map((relaxation) => (
                    <li key={relaxation.query}>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery(relaxation.query)
                          setActiveId(null)
                          inputRef.current?.focus()
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1.5 text-sm ring-1 ring-black/10 transition hover:bg-white"
                      >
                        <X aria-hidden="true" className="size-3.5 text-ink-muted" strokeWidth={2} />
                        Without <span className="font-medium">{relaxation.label}</span>{' '}
                        <span className="text-ink-muted">
                          · {relaxation.count} {relaxation.count === 1 ? 'phone' : 'phones'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div id={listboxId} role="listbox" aria-label="Suggestions">
              {seeAll.length > 0 && <div className="pt-2">{seeAll.map((option) => renderOption(option, 0))}</div>}
              {group('recommended', suggestions.data?.recommendedReason ?? 'Suggested phones', recommended, seeAll.length)}
            </div>
            <p className="px-3 pt-1 pb-4">
              <button
                type="button"
                onClick={() => {
                  onClose()
                  navigate('/smartphones')
                }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-ink underline underline-offset-4"
              >
                Browse all smartphones
                <ArrowRight className="size-4" />
              </button>
            </p>
          </motion.div>
        ) : (
          <>
            {correctedQuery && (
              <p className="flex items-center gap-2 px-3 pt-2 text-sm text-ink-muted">
                <Sparkles aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
                <span className="min-w-0 break-words">
                  Showing results for <span className="font-semibold text-ink">{correctedQuery}</span>.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      navigate(`/search?q=${encodeURIComponent(shownQuery)}&mode=strict`)
                    }}
                    className="underline underline-offset-4 hover:text-ink"
                  >
                    Search instead for “{shownQuery}”
                  </button>
                </span>
              </p>
            )}
            {!correctedQuery && suggestions.data?.normalizedQuery && (
              <p className="flex items-center gap-2 px-3 pt-2 text-sm text-ink-muted">
                <Sparkles aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
                <span className="min-w-0 break-words">
                  {heard === query && (
                    <>
                      Heard <span lang={voiceLanguage}>“{heard}”</span> ·{' '}
                    </>
                  )}
                  Read as <span className="font-semibold text-ink">“{suggestions.data.normalizedQuery}”</span>
                </span>
              </p>
            )}
            <div id={listboxId} role="listbox" aria-label="Suggestions">
              {seeAll.length > 0 && <div className="pt-2">{seeAll.map((option) => renderOption(option, 0))}</div>}
              {group('commands', 'Commands', commands, 0)}
              {group('recent', 'Recent searches', recents, 0)}
              {group('compare', 'Compare', compareOptions, recents.length)}
              {group('viewed', 'Recently viewed', viewedOptions, recents.length)}
              {group('popular', 'Popular', popularOptions, recents.length + viewedOptions.length)}
              {group('try', 'Try searching', examples, recents.length + viewedOptions.length)}
              {!hasQuery && !query && barcodeFormats !== null && barcodeFormats.length === 0 && (
                <p className="px-3 pt-1 pb-3 text-xs text-ink-subtle">
                  Barcode and QR scanning appears here in browsers that can read codes on the device.
                </p>
              )}
              {group('phones', 'Phones', products, seeAll.length)}
              {group(
                'brands',
                hasQuery ? 'Brands' : 'Browse by brand',
                brands,
                seeAll.length + recents.length + examples.length + products.length,
              )}
              {group(
                'categories',
                'Categories',
                categories,
                seeAll.length + recents.length + examples.length + products.length + brands.length,
              )}
            </div>
          </>
        )}
      </div>

      {/* Desktop: the highlighted phone in detail */}
      {previewed && (
        <div className="w-80 shrink-0 overflow-y-auto border-l border-black/[0.06] p-5 max-lg:hidden">
          <SpotlightPreview
            product={previewed.product}
            onOpen={() => go(previewed)}
            onQuickView={() => setQuickView(quickViewOf(previewed))}
          />
        </div>
      )}
      </div>

      {/* Keyboard hints, for keyboard and mouse users on larger screens */}
      <div
        aria-hidden="true"
        className="flex shrink-0 items-center gap-4 border-t border-black/[0.06] px-6 py-3 text-xs text-ink-muted max-sm:hidden"
      >
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> to choose
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>↵</Kbd> to open
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>esc</Kbd> to close
        </span>
        {active?.kind === 'recent' && (
          <span className="flex items-center gap-1.5">
            <Kbd>del</Kbd> to remove
          </span>
        )}
        {quickViewOf(active) ? (
          <span className="flex items-center gap-1.5">
            <Kbd>→</Kbd> quick view
          </span>
        ) : (
          ghost && (
            <span className="flex items-center gap-1.5">
              <Kbd>→</Kbd> complete
            </span>
          )
        )}
        {ghost && quickViewOf(active) && (
          <span className="flex items-center gap-1.5">
            <Kbd>tab</Kbd> complete
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <Kbd>/</Kbd> commands
        </span>
      </div>
    </>
  )
}

/** Placeholder rows shaped like phone suggestions, while the first ones load. */
function SuggestionSkeleton() {
  return (
    <div aria-busy="true" className="px-3 py-3">
      <span className="sr-only">Searching…</span>
      <div aria-hidden="true" className="skeleton rounded-2xl">
        <div className="mx-0 mb-3 h-14 rounded-2xl bg-black/[0.05]" />
        <div className="px-0 pt-2 pb-2">
          <div className="h-3 w-16 rounded-full bg-black/[0.07]" />
        </div>
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 py-2.5">
            <div className="h-12 w-10 shrink-0 rounded-xl bg-black/[0.07]" />
            <div className="min-w-0 flex-1">
              <div className="h-4 w-40 max-w-full rounded-full bg-black/[0.08]" />
              <div className="mt-2 h-3 w-56 max-w-full rounded-full bg-black/[0.06]" />
            </div>
            <div className="h-4 w-16 shrink-0 rounded-full bg-black/[0.08]" />
          </div>
        ))}
      </div>
    </div>
  )
}

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex min-w-5 items-center justify-center rounded-md border border-black/10 bg-white/50 px-1 py-0.5 font-ui text-[11px] text-ink-muted">
      {children}
    </kbd>
  )
}

function OptionContent({ option, query }: { option: Option; query: string }) {
  if (option.kind === 'visual-all') {
    return (
      <>
        <span
          aria-hidden="true"
          className="flex h-12 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-canvas"
        >
          <Search className="size-4" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] break-words text-ink">See all phones in these colours</span>
          <span className="mt-0.5 block text-xs break-words text-ink-muted">{option.colours.join(', ')}</span>
        </span>
      </>
    )
  }
  if (option.kind === 'compare') {
    const names = option.chosen.map((item) => fullProductName(item.brand, item.name))
    return (
      <>
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/70 text-ink ring-1 ring-black/5"
        >
          <ArrowLeftRight className="size-[18px]" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-ink">
            {names.length ? `Compare ${names.length} ${names.length === 1 ? 'phone' : 'phones'}` : 'Compare phones side by side'}
          </span>
          <span className="mt-0.5 block text-xs break-words text-ink-muted">
            {names.length ? names.join(' · ') : 'Prices, storage, colours and stock, up to 3 phones'}
          </span>
        </span>
      </>
    )
  }
  if (option.kind === 'viewed') {
    const colour = option.phone.colorHex ?? '#8e8e95'
    return (
      <>
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: tintedCanvas(colour) }}
        >
          <PhoneVisual
            colorHex={colour}
            lensCount={getPlaceholderArt(option.phone.slug).lensCount}
            kind={getPlaceholderArt(option.phone.slug).kind}
            className="h-[72%] shadow-none"
          />
        </span>
        <span className="min-w-0 flex-1 text-[15px] break-words text-ink">
          {fullProductName(option.phone.brand, option.phone.name)}
          <span className="sr-only">. Viewed recently. Press the right arrow for quick view.</span>
        </span>
      </>
    )
  }
  if (option.kind === 'recent') {
    return (
      <>
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center text-ink-muted">
          <Clock className="size-[18px]" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1 text-[15px] break-words text-ink">
          {option.query}
          <span className="sr-only">. Press Delete to remove.</span>
        </span>
      </>
    )
  }
  if (option.kind === 'popular') {
    return (
      <>
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center text-ink-muted">
          <Flame className="size-[18px]" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1 text-[15px] break-words text-ink">
          {option.query}
          <span className="sr-only">. Popular search.</span>
        </span>
      </>
    )
  }
  if (option.kind === 'command') {
    return (
      <>
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70 text-ink ring-1 ring-black/5"
        >
          <Terminal className="size-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[15px] text-ink">{option.command.label}</span>
          <span className="block text-sm text-ink-muted">{option.command.description}</span>
        </span>
      </>
    )
  }
  if (option.kind === 'clear-history') {
    return (
      <>
        <span aria-hidden="true" className="flex h-8 w-10 shrink-0 items-center justify-center text-ink-muted">
          <Trash2 className="size-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1 text-sm text-ink-muted">Clear recent searches</span>
      </>
    )
  }
  if (option.kind === 'example') {
    return (
      <>
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70 text-ink ring-1 ring-black/5"
        >
          <Sparkles className="size-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1 text-[15px] break-words text-ink">{option.query}</span>
      </>
    )
  }
  if (option.kind === 'all') {
    return (
      <>
        <span
          aria-hidden="true"
          className="flex h-12 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-canvas"
        >
          <Search className="size-4" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] break-words text-ink">
            See all results for <span className="font-semibold">“{option.query}”</span>
          </span>
          <span className="mt-0.5 block text-xs text-ink-muted">Filter by price, storage, colour, stock and store</span>
        </span>
      </>
    )
  }
  if (option.kind === 'product') {
    const { product } = option
    const colour = product.colours[0] ?? '#8e8e95'
    const cities = product.storeCities ?? []
    const soldOut = cities.length === 0
    const details = [
      ...product.storageOptions.map(formatStorage),
      product.colourCount > 1 ? `${product.colourCount} colours` : null,
      soldOut
        ? 'Out of stock'
        : cities.length <= 2
          ? `In stock in ${cities.join(' & ')}`
          : `In stock at ${cities.length} stores`,
    ].filter((part): part is string => Boolean(part))
    return (
      <>
        <span
          aria-hidden="true"
          className={`flex h-12 w-10 shrink-0 items-center justify-center rounded-xl ${soldOut ? 'opacity-50 grayscale-[0.6]' : ''}`}
          style={{ backgroundColor: tintedCanvas(colour) }}
        >
          <PhoneVisual
            colorHex={colour}
            lensCount={getPlaceholderArt(product.slug).lensCount}
            kind={getPlaceholderArt(product.slug).kind}
            className="h-[74%] shadow-none"
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] break-words text-ink">
            <HighlightMatch text={fullProductName(product.brand, product.name)} query={query} />
          </span>
          <span className="mt-0.5 block text-xs text-ink-muted">
            {details.map((part, index) => (
              // Each part stays whole ("256 GB"); lines break between parts
              <span key={part}>
                {index > 0 && ' · '}
                <span className="whitespace-nowrap">{part}</span>
              </span>
            ))}
          </span>
          <span className="sr-only">. Press the right arrow for quick view.</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[11px] text-ink-muted">From</span>
          {soldOut ? (
            <s className="block text-sm font-medium text-ink-subtle tabular-nums">{formatPrice(product.fromPrice)}</s>
          ) : (
            <span className="block text-sm font-medium text-ink tabular-nums">{formatPrice(product.fromPrice)}</span>
          )}
        </span>
      </>
    )
  }

  const isBrand = option.kind === 'brand'
  return (
    <>
      <span
        aria-hidden="true"
        className="flex h-12 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70 text-sm font-semibold text-ink ring-1 ring-black/5"
      >
        {isBrand ? option.name.charAt(0) : <LayoutGrid className="size-4" strokeWidth={1.75} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] break-words text-ink">
          <HighlightMatch text={option.name} query={query} />
        </span>
        <span className="mt-0.5 block text-xs text-ink-muted">
          {isBrand ? 'Brand' : 'Category'} ·{' '}
          {[
            option.productCount > 0 || option.accessoryCount === 0 ? phones(option.productCount) : null,
            option.accessoryCount > 0
              ? `${option.accessoryCount} ${option.accessoryCount === 1 ? 'accessory' : 'accessories'}`
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
    </>
  )
}
