import { Link } from 'react-router'
import { footerNav } from '../../config/navigation'
import { Container } from './Container'
import { Logo } from './Logo'

const footerLinkClass =
  'text-sm text-ink-muted transition-colors duration-300 ease-premium hover:text-ink'

export function Footer() {
  const year = new Date().getFullYear()

  return (
    <footer className="border-t border-line bg-surface">
      <Container className="py-16">
        <div className="grid gap-12 md:grid-cols-[1.5fr_repeat(3,1fr)]">
          <div className="max-w-xs">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">
              A premium smartphone shopping experience, built as an
              independent full-stack portfolio project.
            </p>
          </div>

          {footerNav.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="text-sm font-semibold">{group.title}</h2>
              <ul className="mt-4 space-y-3">
                {group.links.map((link) => (
                  <li key={link.href}>
                    {link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={footerLinkClass}
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link to={link.href} className={footerLinkClass}>
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t border-line pt-8 text-xs text-ink-subtle md:flex-row md:justify-between">
          <p>© {year} Sangeetha Mobiles portfolio project.</p>
          <p className="max-w-xl md:text-right">
            Independent portfolio project, not affiliated with or endorsed by
            Sangeetha Mobiles. All products, prices and stock levels shown are
            fictional development data.
          </p>
        </div>
      </Container>
    </footer>
  )
}
