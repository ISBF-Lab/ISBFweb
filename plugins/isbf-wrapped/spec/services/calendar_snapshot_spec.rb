# frozen_string_literal: true

require "rails_helper"

RSpec.describe IsbfWrapped::CalendarSnapshot do
  fab!(:category)
  fab!(:author, :user)
  fab!(:official_group, :group)

  let(:edition) { IsbfWrapped::Edition.find("2026") }

  before do
    SiteSetting.isbf_wrapped_enabled = true
    SiteSetting.academy_official_group = official_group.id
    SiteSetting.academy_official_category = category.id
    SiteSetting.academy_roles_enabled = true
    freeze_time Time.utc(2026, 12, 2, 16, 2)
  end

  describe ".capture" do
    it "publishes the rounded previous-day value once at the edition's midnight" do
      topic = Fabricate(:topic, user: author, category:)
      Fabricate(:post, user: author, topic:, created_at: 1.week.ago)
      event = Fabricate(:wrapped_calendar_event, topic:, created_at: 1.day.ago)
      additions =
        Fabricate
          .times(6, :user, created_at: 1.month.ago)
          .map do |member|
            Fabricate(
              :wrapped_calendar_addition,
              user: member,
              source_item: event,
              created_at: 1.day.ago,
            )
          end
      Fabricate(:wrapped_calendar_addition, source_item: event)
      queries = []

      ActiveSupport::Notifications.subscribed(
        ->(*args) { queries << args.last[:sql] },
        "sql.active_record",
      ) { Jobs::IsbfWrappedCalendarSnapshot.new.execute({}) }
      additions.first(2).each(&:destroy!)
      described_class.capture(edition)

      expect(described_class.value(edition, as_of: Time.current.iso8601, minimum: 5)).to eq(5)
      expect(queries.grep(/isbf_calendar_entries/).join).not_to match(
        /\b(title|note|location)\b|SELECT .*\.\*/i,
      )
      expect(described_class.value(edition, as_of: 1.day.from_now.iso8601, minimum: 5)).to be_nil

      freeze_time 3.hours.from_now
      expect(IsbfWrapped::FetchCommunity.call(edition:)[:payload][:calendar]).to eq(
        official_events: 1,
        added_to_calendar: 5,
      )
    end

    it "leaves a missed capture unavailable for that date" do
      freeze_time 4.minutes.from_now

      expect(described_class.capture(edition)).to be_nil
      expect(described_class.value(edition, as_of: Time.current.iso8601, minimum: 5)).to be_nil
    end

    it "requires enough distinct members even when one account exceeds the count threshold" do
      topic = Fabricate(:topic, user: author, category:)
      Fabricate(:post, user: author, topic:, created_at: 1.week.ago)
      member = Fabricate(:user, created_at: 1.month.ago)
      Fabricate
        .times(6, :wrapped_calendar_event, topic:, created_at: 1.day.ago)
        .each do |event|
          Fabricate(
            :wrapped_calendar_addition,
            user: member,
            source_item: event,
            created_at: 1.day.ago,
          )
        end

      described_class.capture(edition)

      expect(described_class.value(edition, as_of: Time.current.iso8601, minimum: 5)).to be_nil
    end
  end
end
