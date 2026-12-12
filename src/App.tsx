// Temporary page used to confirm that Tailwind CSS is working.
// It will be replaced by the real homepage in a later step.
function App() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-neutral-950 px-6 text-center text-neutral-100">
      <p className="text-sm font-medium tracking-[0.3em] text-neutral-400 uppercase">
        Development build
      </p>
      <h1 className="text-5xl font-semibold tracking-tight sm:text-7xl">
        Sangeetha Mobiles
      </h1>
      <p className="max-w-md text-lg text-neutral-400">
        If this text is centred on a dark background, Tailwind CSS is working.
      </p>
      <button
        type="button"
        className="rounded-full bg-white px-6 py-3 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200"
      >
        Hover over me
      </button>
    </main>
  )
}

export default App
