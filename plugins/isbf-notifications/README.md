# ISBF Notifications

Groups existing Discourse notifications by topic and action. No tables, migrations,
notification delivery changes, or Core edits. Enable `isbf_notifications_enabled`
after installing the matching ISBF-UI theme.

Authenticated read APIs:

- `GET /isbf/notifications/groups.json?tab=all|mentions&filter=all|unread`: complete topic groups and
  standalone native notices, ordered by latest notification; signed cursor pagination.
- `GET /isbf/notifications/groups/:topic_id/actions/:action.json`: lazy action details.
  `limit` defaults to 20 and is capped at 50.

Both APIs default to `filter=all`. Unread filtering runs before topic/action
grouping and applies to lazy details as well. Detail URLs carry the selected tab
and filter; signed cursors are bound to both. Existing cursors without a filter
remain valid for `all`.

The mentions tab includes mentions, group mentions, replies, and reactions.
Likes/reactions use existing surviving actions on posts referenced by the recipient's
notifications, capped at the notification timestamp, and deduplicate each person per
topic/action. Other actions retain the available native notification records.
Historical cross-topic summaries remain standalone. Purged events are not reconstructed.

Both APIs enforce recipient, topic, and post visibility. Expanding groups never marks
notifications read. Navigation and bulk marking remain native Discourse operations.
Disabling the setting restores the native notification page in the matching theme.

The private user custom field `isbf_notification_badge_style` accepts `number` or
`dot` through the native user update API. The current-user serializer supplies
`number` when no preference exists. The field is not published on public profiles.
The matching theme uses native grouped unread counters, rather than counters that
exclude already-seen notices, and retains native marking/navigation behavior.

The private user custom field `isbf_notification_filter` accepts `all` or `unread`
through the same user update API. It is serialized only for the current user and
defaults to `all`. The theme reads it before its first grouped request and applies
a new selection after a successful save. Both tabs share the preference; returning,
refreshing, or signing in on another device restores the saved selection. A failed
save preserves the previous selection and offers a retry in the notification menu.

## Group pagination and performance

The list ranks candidate groups in SQL, checks topic and post visibility in batches,
and fetches summaries for the visible page. A hidden post can change a group's
rank. The next page therefore checks all matching notices in a candidate topic
before deciding whether it falls after the signed cursor. Detail queries start
with the requested topic. SQL still aggregates the matching history for the list.
Large individual topics and many hidden groups can increase the work per page.

Run the optional benchmark in a dedicated test database with plugins loaded.

```sh
ISBF_NOTIFICATIONS_BENCHMARK=1 bin/rspec plugins/isbf-notifications/spec/benchmark/grouped_notifications_spec.rb --order defined
```

The comparison used the same spec on `4b48291909` and this branch. Each visible
topic has one reply notification at the same timestamp. The first page contains
20 groups and the detail page contains one reply. With the Active Record query
cache disabled, one warm-up precedes a separate instrumented call and 20 timed
service calls. Rows sum the result counts reported by `sql.active_record`.
Database scans are outside this metric. Posts count Active Record instantiations.
Allocations use the lower median of process-wide Ruby object count deltas.
P95 is the 19th sorted time in milliseconds. Each cell shows baseline → change.

| Notices | Page | Rows | Posts | Allocations | P95 (ms) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 100 | Groups | 563 → 147 | 100 → 21 | 19,214 → 11,046 | 64.18 → 109.50 |
| 100 | Details | 504 → 7 | 100 → 1 | 12,396 → 3,279 | 48.04 → 42.00 |
| 1,000 | Groups | 5,063 → 147 | 1,000 → 21 | 100,223 → 11,046 | 298.50 → 40.77 |
| 1,000 | Details | 5,004 → 7 | 1,000 → 1 | 91,605 → 3,279 | 353.56 → 17.56 |
| 10,000 | Groups | 50,063 → 147 | 10,000 → 21 | 910,267 → 11,046 | 2,532.32 → 93.55 |
| 10,000 | Details | 50,004 → 7 | 10,000 → 1 | 883,645 → 3,279 | 2,289.22 → 16.59 |

The 100-notice group P95 increased in the separate runs above. A second test
alternated the two implementations in one process on the same 100 notices,
reversing the order each round. After five warm-up rounds, 100 calls per version
gave a median of 56.99 → 34.06 ms and a P95 of 66.87 → 39.45 ms. The small
sample regression did not reproduce. These timings are local measurements.
