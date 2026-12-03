# frozen_string_literal: true

module ::IsbfWrapped
  module CalendarActivity
    def self.official_events(cutoff)
      unless defined?(::IsbfCalendar::OfficialItem) &&
               (category = ::IsbfCalendar.official_category_id)
        return
      end

      public_topics =
        PublicPosts
          .scope
          .where(post_number: 1, topics: { category_id: category })
          .where("posts.created_at < ?", cutoff)
          .select(:topic_id)

      ::IsbfCalendar::OfficialItem
        .active
        .where(schedule_kind: "event", topic_id: public_topics)
        .where("isbf_calendar_official_items.created_at < ?", cutoff)
    end

    def self.additions(edition, cutoff)
      events = official_events(cutoff)
      return unless events

      ::IsbfCalendar::Entry.where(
        source_item_id: events.select(:id),
        created_at: edition.starts_at...cutoff,
      )
    end
  end
end
