/**
 * Brand and model together, without repeating the brand when the model
 * name already starts with it: "Apple iPhone 16", but "OnePlus 13" rather
 * than "OnePlus OnePlus 13".
 */
export function fullProductName(brand: string, name: string): string {
  return name.toLowerCase().startsWith(brand.toLowerCase()) ? name : `${brand} ${name}`
}
