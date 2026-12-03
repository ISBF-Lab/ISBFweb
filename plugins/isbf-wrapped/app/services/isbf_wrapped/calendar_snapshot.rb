# frozen_string_literal: true

module ::IsbfWrapped
  module CalendarSnapshot
    CAPTURE_WINDOW = 5.minutes

    def self.capture(edition, now: Time.current)
      date = now.in_time_zone(edition.zone).to_date
      return if date <= edition.launch_on || date > edition.ends_on

      cutoff = edition.midnight(date)
      return if now >= cutoff + CAPTURE_WINDOW

      minimum = SiteSetting.isbf_wrapped_min_cell_size
      key = snapshot_key(edition, date, minimum)
      return if Discourse.redis.exists?(key)

      additions = CalendarActivity.additions(edition, cutoff)
      return unless additions

      count, members =
        additions.where(
          user_id: Population.members.where("users.created_at < ?", cutoff).select(:id),
        ).pick(Arel.sql("COUNT(*)"), Arel.sql("COUNT(DISTINCT isbf_calendar_entries.user_id)"))
      value = (count / minimum) * minimum if members >= minimum
      snapshot = { value:, captured_at: now.utc.iso8601 }
      options = date == edition.ends_on ? { nx: true } : { nx: true, ex: 3.days.to_i }
      Discourse.redis.set(key, snapshot.to_json, **options)
    end

    def self.value(edition, as_of:, minimum:)
      date = [Time.iso8601(as_of).in_time_zone(edition.zone).to_date, edition.ends_on].min
      snapshot = Discourse.redis.get(snapshot_key(edition, date, minimum))
      JSON.parse(snapshot).fetch("value") if snapshot
    end

    def self.snapshot_key(edition, date, minimum)
      "isbf_wrapped:calendar:v#{VERSION}:#{edition.year}:#{date.iso8601}:k#{minimum}"
    end
    private_class_method :snapshot_key
  end
end
