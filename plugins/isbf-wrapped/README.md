# ISBF Wrapped

Member-only annual review at `/wrapped/<year>`: a standalone page (`web/`, served from
`web/dist` through the `web/asset-manifest.json` allow-list) with a community chapter and a
personal chapter that is computed only after the member asks for it.

## Settings

| Setting | Purpose |
| --- | --- |
| `isbf_wrapped_enabled` | Turns the page, its data, the link card and the announcement on. |
| `isbf_wrapped_years` | Editions members can open. |
| `isbf_wrapped_notify_years` | Editions announced with one notification per member. Empty by default. |
| `isbf_wrapped_min_cell_size` | Smallest number of distinct members behind any published group. |
| `isbf_wrapped_*_cache_minutes`, `isbf_wrapped_personal_rate_limit_per_hour` | Caching and rate limits. |

## A new year

1. Add the year to `config/editions.yml` with its `name` (2026 is “元年”), dates and tiers, and
   its page content under `web/content/<year>/`; release the plugin.
2. Add the year to `isbf_wrapped_years`.
3. When the page should be announced, add the year to `isbf_wrapped_notify_years`.

No code changes are needed for the link card or the announcement: both read the edition.

## Link card

A link to `/wrapped` or `/wrapped/<year>` on its own line in a post becomes a card
(`Oneboxer` local handler); inside a sentence it reads “ISBF-One 元年 2026”
(`InlineOneboxer`). The card holds only the edition name and year, never community or personal
data, and is written in the site's default language because cooked posts are shared. Disabled
or unknown years stay plain links. Posts cooked before the plugin was installed need a rebake.

## Announcement

Adding a year to `isbf_wrapped_notify_years` enqueues `Jobs::IsbfWrappedNotify`; the hourly
`Jobs::IsbfWrappedNotifySweep` reaches members who join later. Each member receives one
`custom` notification per year (`data.message` is `isbf_wrapped.ready`). Pool accounts and
suspended users are skipped. Custom notifications are neither emailed nor pushed.

`isbf_wrapped_deliveries` stores only the member ID and year. The unique pair and
the notification commit together. A failed insert can be retried and pruning old
notifications no longer makes members eligible again. The upgrade backfills pairs
from surviving announcements. A member whose only evidence was purged before the
upgrade may receive one more announcement if that year remains enabled for delivery.

Custom notifications share one renderer in the forum, so
`initializers/isbf-wrapped-notifications.js` extends the class already registered (for
example by the avatar-frame plugin) and only takes over its own message.

## Data and privacy

- Contract v1 lives in `web/src/data/contract.js` with fixtures in `web/fixtures/`. Fields
  are only ever added and are optional on the page; the cache revision in
  `app/services/isbf_wrapped/cache.rb` is bumped whenever a payload gains fields.
- Community figures are suppressed below `isbf_wrapped_min_cell_size` distinct members,
  including complements that would reveal a small group.
- Personal figures are the viewer's own counts. Other people appear only as distinct-member
  counts, never by name or id. Anonymous posts belong to pool accounts and never reach a
  personal report; no query reads anonymous ownership.

## Tests

- `bin/rspec plugins/isbf-wrapped/spec`
- `bin/qunit --standalone --target isbf-wrapped --filter 'ISBF wrapped'`
- `pnpm --dir plugins/isbf-wrapped/web --ignore-workspace test`, then `build`; CI checks that
  the committed `dist` matches the source.
