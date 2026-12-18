# Catalogue seed data (seeds 003–005)

Development data for the portfolio shop: real phone and accessory specs, plus clearly marked sample prices and stock.
This is **not** Sangeetha Mobiles data, and nothing here is a real offer or real stock.

## Files

| File | What it is |
|---|---|
| `batch_a_flagships.json` | Batch A: real specs for the 10 phones that already existed (their SKUs are unchanged) |
| `batch_b_budget_midrange.json` | Batch B: 10 new budget / mid-range / upper-mid-range phones |
| `batch_c_accessories.json` | Batch C: 10 accessories and the accessory categories |
| `build_catalog_seeds.py` | Turns the JSON into the SQL seed files (standard library only) |
| `../003_catalog_flagship_specs.sql`, `../004_catalog_budget_midrange.sql`, `../005_catalog_accessories.sql` | **Generated.** Edit the JSON, then rebuild. Don't edit the SQL by hand. |

Each product in the JSON keeps two parts apart:

- **`real`**: facts from public manufacturer and spec pages. This covers specs, official colour names, RAM/storage options, India launch MRP, launch date and the source pages. Colour hex codes are close approximations, because manufacturers don't publish hex values.
- **`dev`**: fictitious sample data. This covers the selling-price discount, the "new arrival" flag, the `DEV-` SKU code and the stock in the `DEV-` stores.

Anything that could not be verified is **left out**, never guessed. Where a product needs an MRP and no India MRP could be verified, the variant has `"mrpIsSample": true` and the product page says the MRP is sample data. This applies to Pixel 10 Pro 512 GB (not sold in India), Spigen glass for the S25 Ultra, and the Anker power bank.

## How to apply (once, in order)

```bash
psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/migrations/006_catalog_specs.sql
psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/roles/005_grant_api_catalog.sql
psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/seeds/003_catalog_flagship_specs.sql
psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/seeds/004_catalog_budget_midrange.sql
psql -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database/seeds/005_catalog_accessories.sql
```

The migration runs **once**. The three seed files are **idempotent**: running them again creates no duplicates and leaves every stock row as it is.

## Research method and limits

The specs were researched with web search. In the research session, direct page fetching was blocked by the network allowlist. So every value comes from search-result text quoting official pages (apple.com, samsung.com, store.google.com, oneplus.in, mi.com, nothing.tech, spigen.in and others) or reputable spec/news sites, cross-checked where possible.
Each product's `sources` list says which value came from which page. Re-verify against the official pages before relying on any figure.

## Unverified or skipped fields (left out of the seeds)

### Batch A: Real specs for the 10 existing flagship phones

- **Apple iPhone 16**: `batteryMah`, `display.refreshHz`
- **Apple iPhone 16 Pro**: `batteryMah`, `frontCamera`, `wiredChargingW`
- **Apple iPhone 15**: `batteryMah`, `display.peakBrightnessNits`, `frontCamera`, `wirelessChargingW`, `wiredChargingW`
- **Apple iPhone 17 Pro**: `batteryMah`
- **Apple iPhone 17 Pro Max**: `batteryMah`, `batteryNote`
- **Google Pixel 10 Pro**: `variants[512].mrpInr`, `wirelessChargingW`, `wiredChargingW` · sample MRP for: 512 GB
- **OnePlus OnePlus 13**: `display.resolution`, `batteryMah`
- **Samsung Galaxy S25 Ultra**: `os`
- **Samsung Galaxy Z Fold7**: `os`
- **Xiaomi Xiaomi 15 Ultra**: `indiaLaunchDate`, `rearCamera`

### Batch B: 10 budget, mid-range and upper-mid-range smartphones

- **Samsung Galaxy M15 5G**: `ipRating`, `wirelessChargingW`, `batteryNote`, `mrpInr (launch price, not labelled MRP)`
- **Redmi Redmi Note 14 5G**: `wirelessChargingW`, `batteryNote`, `mrpInr (launch price, not labelled MRP)`
- **CMF CMF Phone 1**: `weightG`, `wirelessChargingW`, `batteryNote`, `mrpInr (launch price, not labelled MRP)`
- **Nothing Phone (3a)**: `wirelessChargingW`, `batteryNote`, `mrpInr (launch price, not labelled MRP)`
- **OnePlus Nord 4**: `wirelessChargingW`, `batteryNote`, `mrpInr (launch price, not labelled MRP)`
- **Samsung Galaxy A55 5G**: `wirelessChargingW`, `batteryNote`, `mrpInr (launch prices conflict; see notes)`, `colours (Lilac availability in India conflicts)`
- **iQOO Z9s Pro 5G**: `weightG`, `wirelessChargingW`, `batteryNote`, `mrpInr (launch price, not labelled MRP)`
- **OnePlus 13R**: `wirelessChargingW`, `mrpInr (launch price, not labelled MRP)`, `display.type (LTPO wording not confirmed; 1-120 Hz confirmed)`
- **Google Pixel 9a**: `mrpInr (launch price, not labelled MRP)`
- **vivo V50 5G**: `weightG`, `wirelessChargingW`, `batteryNote`, `mrpInr (launch price, not labelled MRP)`

### Batch C: 10 accessories (chargers, audio, protection, power, cables)

- **Apple 20W USB-C Power Adapter**: `specs.protocols`, `indiaLaunchDate`
- **Samsung 45W Power Adapter (Super Fast Charging 2.0)**: `indiaLaunchDate`, `specs.protocols (PPS confirmed only on Singapore listing)`
- **OnePlus SUPERVOOC 100W Dual Ports Power Adapter**: `indiaLaunchDate`
- **Apple AirPods Pro (2nd generation) with MagSafe Charging Case (USB-C)**: `specs.codecs`
- **Nothing Ear (a)**: all fields found
- **OnePlus Buds 3**: `specs.codecs (SBC not confirmed)`
- **Spigen Ultra Hybrid Case**: `indiaLaunchDate`, `Black colour availability in India`, `second colour for iPhone 16 fit`
- **Spigen GLAS.tR EZ Fit Tempered Glass Screen Protector (2-Pack)**: `specs.thicknessMm`, `options[Galaxy S25 Ultra].mrpInr`, `indiaLaunchDate` · sample MRP for: Galaxy S25 Ultra
- **Anker Power Bank (20K, 30W)**: `mrpInr`, `indiaLaunchDate`, `specs.protocols (PD per retailers, not Anker page)` · sample MRP for: base
- **UGREEN 100W USB-C to USB-C Braided Cable (E-Marker)**: `colours (name/hex)`, `indiaLaunchDate`, `specs.currentA (derived: 100W = 20V x 5A with e-marker)`

### Pages that failed to fetch

- https://support.apple.com/en-in/121029 (DNS blocked (host not in session network allowlist))
- https://support.apple.com/en-in/121031 (DNS blocked (host not in session network allowlist))
- https://support.apple.com/en-in/111831 (DNS blocked (host not in session network allowlist))
- https://www.apple.com/in/iphone-16/specs/ (DNS blocked (host not in session network allowlist))
- https://www.gsmarena.com/apple_iphone_16-13317.php (DNS blocked (host not in session network allowlist))
- https://www.samsung.com/in/smartphones/galaxy-s25-ultra/specs/ (DNS blocked (host not in session network allowlist))
- https://www.gsmarena.com/samsung_galaxy_m15-12950.php (getaddrinfo ENOTFOUND: host not in this session's allowed network domains)
- https://news.samsung.com/in/samsung-unveils-galaxy-m55-5g-galaxy-m15-5g-with-segment-leading-super-amoled-plus-display-powerful-processor-and-stylish-design-in-india (getaddrinfo ENOTFOUND: host not in this session's allowed network domains)
- https://www.fonearena.com/blog/421122/samsung-galaxy-m15-5g-price-india-specifications.html (getaddrinfo ENOTFOUND: host not in this session's allowed network domains)
- https://www.apple.com/in/shop/product/MHJD3HN/A/20w-usb-c-power-adapter (DNS ENOTFOUND - host not in session network allowlist)
- https://www.samsung.com/in/mobile-accessories/45w-power-adapter-black-ep-t4511nbngin (DNS ENOTFOUND - host not in session network allowlist)
- https://www.oneplus.in/product/oneplus-supervooc-100w-dual-ports-power-adapter (DNS ENOTFOUND - host not in session network allowlist)
- https://www.reliancedigital.in/product/oneplus-supervooc-vcbauaih-100w-dual-ports-power-adapter-white-lt4760-7536747 (DNS ENOTFOUND - host not in session network allowlist)
