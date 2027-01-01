# Activity CSV

In Activity, apply the search and filters with **Search**, then choose **Export CSV**. Edits that have not been applied do not change the export. The download includes every matching page, newest first, even from an older page or a detail link. No matches produce a header only.

The [download handler](../src/modules/ledger/export.ts) uses a read-only form POST to avoid service-worker GET caching. It takes the household scope from the route, discards pagination and detail parameters and starts with the [Activity reader](../src/modules/ledger/activity.ts). Each subsequent page uses the reader's own occurrence-time and ID cursor and ordinary authenticated database permissions. A household filter can only narrow that scope. The file streams in pages without server-side storage. Concurrent edits can affect later pages. If a download is interrupted, discard it and retry.

The UTF-8 file includes a byte-order mark, comma delimiters and CRLF record endings. All fields are quoted. Internal quotes are doubled and embedded line breaks are retained. Potential formula cells receive a leading apostrophe. Treat exported text as untrusted when importing into spreadsheets, especially after resaving. Keep downloaded financial records private.

- **Date** is the calendar day in the household reporting zone. **Occurred at** retains the database timestamp and precision.
- **Amount** is a positive decimal magnitude in the row's currency. **Type** supplies the direction. **Amount (minor units)** is the exact integer. Group totals by currency. Import these columns as text when spreadsheet auto-formatting could lose digits or trailing zeros.
- Names follow current visibility, including visible archived wallets and envelopes. An inaccessible reference is marked unavailable. When a member name is unavailable, the file uses a short identifier from the authorized transaction.
- The export covers the income and expense records listed in Activity. The separately proposed wallet transfer journal in PR #19 does not create Activity entries or affect CSV totals. No transfer migration is required for this export.
