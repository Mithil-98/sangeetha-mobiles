// Development-only search tools: the X-ray ranking view (/xray in search)
// and the /dev/search-insights page. Off unless the frontend is started with
// VITE_SEARCH_DEV_TOOLS=true (e.g. in a .env.local file, which Git ignores).
// The backend checks its own SEARCH_DEV_TOOLS flag too, so turning this on
// alone shows nothing.
export const searchDevTools = import.meta.env.VITE_SEARCH_DEV_TOOLS === 'true'
