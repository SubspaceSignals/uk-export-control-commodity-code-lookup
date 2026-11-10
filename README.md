# UK Commodity Lookup Tool

## Providing commodity classification, duties, import/export controls, and sanctioned items list identification.

CI status is visible in the actions tab.

This project and all assets are provided for use under MIT license. Use of the commodity code lookup falls under UK open government license (https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). For full terms of use, please visit the trade tariff service documentation (https://docs.trade-tariff.service.gov.uk/).

# App UI example

![Example of UI with arbitrary codes for demonstration](src/assets/Example.png)

# App Functionality + Use Cases

The app accepts 8 or 10 digit commodity codes in 1 batch for lookup in the UK government's commodity code API. Returned are details on the classification hierarchy, duty, VAT rates, import/export controls and document codes.

**Mass Validation** - Dozens of codes can be checked at once for legitimacy, relevance and declarability.

**Translate commodity codes fast** - To address circumstantial use of items depending on code suffix, if a code is 8 digits or the 10 digit code is not declarable, on selection there will be options for alternative declarable commodity codes. This allows a much faster verification of codes when producing a manifest.

**Excel compatibility** - Whilst the detail is navigable on the app, 2 CSVs can be outputted, one being a summary of the code hierarchies, and one with full details of tax and controls line by line per code.

# Live Demo

Live demo is available at: https://subspacesignals.github.io/uk-export-control-commodity-code-lookup/

The following codes are used as an example to demonstrate.

4202929110
84212300
7318121000
54354365

![Example of hierarchy](src/assets/details.png)

The first code hierarchy in full.

![alt text](src/assets/not-declarable.png)

This commodity requires further specification, as the -00 code suffix is not declarable.

![alt text](src/assets/export-restriction.png)

Selecting "other" and navigating to the controls tab, we see the list of controls that apply to this code. This code has restriction on export to Belarus. Condition, document number, requirement, and legal basis are available per control.

![alt text](src/assets/error.png)

The final code is erroneous.

# How it works

This application was created through vite and react, adapting a prototype created for personal use.

### 404

Calls for codes that exist can return 404. A call to /commodities/84212300**00** will return 404 as it's non-declarable. A fallback is required where upon 404, the 8 digit code checks for children in a heading lookup.

### Code in a Haystack - handling JSON structure

The classification tree can't be built from position, as the ordering is not guaranteed. Instead, ancestors are indicated by parent_sid on the node. Codes aren't unique. Searching by goods_nomenclature_item_id matches the next response in the array, so to avoid this, producline_suffix is matched before moving down the tree.

# Architecture

```

src/
  domain/   Functions
    validate.ts   Input cleanse 8/10 digit rules
    hierarchy.ts    Section, Chapter, Heading, Ancestors, then commodity
    headingTree.ts    Tree reconstruction from parent_sid linking
    measures.ts   Import/export measures, duty rates, conditions
    text.ts   HTML strip where no *_plain field exists
    results.ts    Result union type
  
  api/    Network only, knows domain types, contains no parsing
    types.ts    JSON:API resource shapes and tariff attrib.
    client.ts   Fetch, retry, backoff, abort, error extract
    cache.ts    Keyed, versioned, promise coalescing cache
    lookup.ts   Orchestrates the commodity  then heading fallback

  export/
    csv.ts    Summary and detail CSV builders

  components/ Presentation
  App.tsx   State and coordination

tests/
  fixtures/ Real api responses, captured by scripts/fetch-fixtures.mjs

```

Dependencies are unidirectional. domain/ imports only its own types, and so the parsers are testable without a browser. Runs in under a second.

lookupCode **never throws**. All outcomes, invalid input, timeout, missing code, non-declarable code, malformed response, are returned as a LookupResult. The calling component branches on kind rather than wrapping calls in try/catch, and so one failed code doesn't affect the rest.

Batch behaviour: Four workers pull from a shared queue, so four requests at once. Rendered in correct order as each is allocated a slot.

Network handling: Requests time out at 15 seconds, and 429 and 5xx responses retry up to 3 times with exponential backoff and jitter to prevent hitting rate limit on repeat.

Caching: Keys are v{schema}:{kind}:{code}:{date} - Schema version invalidates entries when parsers output shape changes, date prevents cache result carrying over past a tariff update, and in-flight promise is cached rather than the resolved value - concurrent requests for the same code collapse into one network call. Successful lookups are cached for 24 hours, and 404s are cached for 1 hour, failures aren't cached.

Prototype: This project was adapted from a single file prototype built for personal use, and is not included.

# Testing

55 tests across 5 files, run against real API responses rather than mocks.

# Running locally

Trade Tariff API is public and unauthenticated.
```
git clone https://github.com/SubspaceSignals/uk-export-control-commodity-code-lookup.git
cd uk-export-control-commodity-code-lookup
npm install
npm run dev
```
Opens at `localhost:5173`.

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Serves the build locally |
| `npm run lint` | ESLint |
| `npx vitest run` | Tests, single pass |
| `node scripts/fetch-fixtures.mjs` | Refreshes test fixtures from the live API |

Requires Node 20 or later.

# Suggest codes from a description (local only)

An optional panel suggests commodity codes from a free-text product description, using the
[hs-rag-classifier](https://github.com/SubspaceSignals/hs-rag-classifier) service running on your
own machine. It is **off by default**: the deployed site and normal builds do not include it.
Suggestions are advisory only, not a legal ruling.

To try it:

1. Start the hs-rag-classifier stack (see that repository's README). Its API listens on
   `127.0.0.1:8000` only.
2. Start this app's development server with the flag set:

   ```
   VITE_ENABLE_SUGGEST=true npm run dev
   ```

3. Open `localhost:5173`, describe the goods in the suggest panel and pick a suggested code to see
   its classification, duty and controls through the existing lookup.

The development server proxies `/api` to `http://127.0.0.1:8000` (`vite.config.ts`), so the
browser only talks to its own origin and the service needs no CORS settings. A production build
made without the flag contains none of the panel's code.
