const SITE_NAME = 'Sangeetha Mobiles'

interface PageTitleProps {
  /** Page name shown in the browser tab. Leave empty on the homepage. */
  title?: string
}

/**
 * Sets the browser tab title. React 19 moves a <title> rendered anywhere in
 * the page into the document <head> automatically.
 */
export function PageTitle({ title }: PageTitleProps) {
  return <title>{title ? `${title} | ${SITE_NAME}` : SITE_NAME}</title>
}
