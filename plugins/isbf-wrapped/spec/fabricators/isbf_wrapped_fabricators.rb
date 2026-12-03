# frozen_string_literal: true

Fabricator(:wrapped_pool_account, class_name: "IsbfAnonymous::PoolAccount") do
  user
  slot { sequence(:wrapped_anonymous_slot) { |number| 50_000 + number } }
end

Fabricator(:wrapped_calendar_event, class_name: "IsbfCalendar::OfficialItem") do
  topic
  title "Official event"
  starts_at { 1.hour.from_now }
  ends_at { 2.hours.from_now }
end

Fabricator(:wrapped_calendar_addition, class_name: "IsbfCalendar::Entry") do
  user
  source_item { Fabricate(:wrapped_calendar_event) }
  title "Personal event title"
  note "Personal note"
  location "Personal location"
  starts_at { 1.hour.from_now }
  ends_at { 2.hours.from_now }
end
