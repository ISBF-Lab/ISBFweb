# frozen_string_literal: true

require "rails_helper"

RSpec.describe IsbfWrapped::FetchPersonal do
  fab!(:user)
  fab!(:other, :user)

  let(:edition) { IsbfWrapped::Edition.find("2026") }

  before { SiteSetting.isbf_wrapped_enabled = true }

  describe ".call" do
    it "uses the calendar year in Shanghai and clips records at the instant of the report" do
      freeze_time Time.utc(2026, 12, 31, 10)
      Fabricate(:post, user:, created_at: Time.utc(2025, 12, 31, 16, 30))
      Fabricate(:post, user:, created_at: Time.utc(2025, 12, 31, 15, 59))
      Fabricate(:post, user:, created_at: Time.utc(2026, 12, 31, 12))
      Fabricate(:post, user:, created_at: Time.utc(2026, 12, 31, 16, 30))

      first_result = described_class.call(edition:, guardian: user.guardian)
      expect(first_result).to run_successfully
      expect(first_result[:payload]).to include(topics: 1, first_post_on: "2026-01-01")

      freeze_time Time.utc(2027, 1, 1, 10)
      Discourse.cache.delete("isbf_wrapped:me:v1:2026:#{user.id}")
      finished_result = described_class.call(edition:, guardian: user.guardian)
      expect(finished_result).to run_successfully
      expect(finished_result[:payload]).to include(topics: 2, as_of: "2026-12-31T16:00:00Z")
    end

    it "uses native visit dates with one bit per day and selects the earliest tied streak" do
      freeze_time Time.utc(2026, 10, 8, 17)
      [3, 4, 5, 7, 8, 11].each do |day|
        Fabricate(:user_visit, user:, visited_at: Date.new(2026, 10, day))
      end
      Fabricate(:user_visit, user: other, visited_at: Date.new(2026, 10, 6))

      result = described_class.call(edition:, guardian: user.guardian)

      expect(result).to run_successfully
      expect(result[:payload][:visits]).to eq(
        days: 4,
        map: "110110",
        longest_streak: {
          days: 2,
          from: "2026-10-04",
          to: "2026-10-05",
        },
      )
    end

    it "attributes only eligible likes and public topics to the current user" do
      freeze_time Time.utc(2026, 12, 3, 10)
      own_post = Fabricate(:post, user:, created_at: 2.weeks.ago)
      other_post = Fabricate(:post, user: other, created_at: 2.weeks.ago)
      pool_user = Fabricate(:wrapped_pool_account).user
      pool_post = Fabricate(:post, user: pool_user, created_at: 2.weeks.ago)
      Fabricate(:like, post: own_post, user: other, created_at: 1.week.ago)
      Fabricate(:like, post: own_post, user: pool_user, created_at: 1.week.ago)
      Fabricate(:like, post: other_post, user:, created_at: 1.week.ago)
      Fabricate(:like, post: pool_post, user:, created_at: 1.week.ago)
      Fabricate(:like, post: other_post, user: other, created_at: 1.week.ago)
      Fabricate(:like, post: own_post, user:, created_at: 1.week.ago)

      result = described_class.call(edition:, guardian: user.guardian)

      expect(result).to run_successfully
      expect(result[:payload][:likes]).to eq(given: 2, received: 1)
      expect(result[:payload][:top_category]).to eq(
        name: own_post.topic.category.name,
        slug: own_post.topic.category.slug,
        topics: 1,
      )
    end

    it "leaves a linked pool post unattributed and queries neither ownership nor view data" do
      freeze_time Time.utc(2026, 12, 3, 10)
      pool_user = Fabricate(:wrapped_pool_account).user
      Fabricate(
        :post,
        user: pool_user,
        created_at: 2.weeks.ago,
        custom_fields: {
          IsbfAnonymous::OWNER_FIELD => user.id,
        },
      )
      queries = []
      subscriber = ->(*event) { queries << event.last.fetch(:sql) }
      result = nil

      ActiveSupport::Notifications.subscribed(subscriber, /sql\.(active_record|mini_sql)/) do
        result = described_class.call(edition:, guardian: user.guardian)
        IsbfWrapped::FetchCommunity.call(edition:)
      end

      expect(result).to run_successfully
      expect(result[:payload]).to include(
        has_posts: false,
        first_post_on: nil,
        topics: 0,
        replies: 0,
      )
      expect(queries.join("\n")).not_to match(
        /post_custom_fields|#{IsbfAnonymous::PoolAssignment.table_name}|\bisbf_view\w*/,
      )
    end
  end
end
