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
      Discourse.cache.delete("isbf_wrapped:me:v1r#{IsbfWrapped::Cache::REVISION}:2026:#{user.id}")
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

    it "describes the viewer's own year with counts only, leaving pool accounts out" do
      freeze_time Time.utc(2026, 12, 3, 10)
      own_category = Fabricate(:category)
      other_category = Fabricate(:category)
      own_topic =
        Fabricate(
          :post,
          user:,
          topic: Fabricate(:topic, user:, category: own_category),
          created_at: Time.utc(2026, 10, 9, 15),
        )
      other_topic =
        Fabricate(
          :post,
          user: other,
          topic: Fabricate(:topic, user: other, category: other_category),
          created_at: Time.utc(2026, 10, 20),
        )
      Fabricate(:post, user:, topic: other_topic.topic, created_at: Time.utc(2026, 11, 2, 2))
      Fabricate(:post, user: other, topic: own_topic.topic, created_at: Time.utc(2026, 11, 3))
      pool_user = Fabricate(:wrapped_pool_account).user
      pool_reply =
        Fabricate(:post, user: pool_user, topic: own_topic.topic, created_at: Time.utc(2026, 11, 4))
      Fabricate(:like, post: own_topic, user: other, created_at: 1.week.ago)
      Fabricate(:like, post: own_topic, user: pool_user, created_at: 1.week.ago)
      Fabricate(:like, post: other_topic, user:, created_at: 1.week.ago)
      Fabricate(:like, post: pool_reply, user:, created_at: 1.week.ago)
      Fabricate(
        :user_visit,
        user:,
        visited_at: Date.new(2026, 10, 9),
        posts_read: 10,
        time_read: 600,
      )
      Fabricate(
        :user_visit,
        user:,
        visited_at: Date.new(2026, 11, 2),
        posts_read: 5,
        time_read: 150,
      )

      payload = described_class.call(edition:, guardian: user.guardian)[:payload]

      expect(payload[:first_post]).to eq(
        on: "2026-10-09",
        kind: "topic",
        category: {
          name: own_category.name,
          slug: own_category.slug,
        },
        hour: 23,
      )
      expect(payload[:people]).to eq(replied_to: 1, replied_by: 1, liked: 1, liked_by: 1)
      expect(payload[:reading]).to eq(posts: 15, minutes: 12)
      expect(payload[:hours].size).to eq(24)
      expect(payload[:hours].values_at(10, 23)).to eq([1, 1])
      expect(payload[:hours].sum).to eq(2)
      expect(payload[:categories]).to contain_exactly(
        { name: own_category.name, slug: own_category.slug, topics: 1, replies: 0 },
        { name: other_category.name, slug: other_category.slug, topics: 0, replies: 1 },
      )

      weeks = payload[:weekly]
      expect(weeks.size).to eq(13)
      expect(weeks[0]).to eq(
        starts_on: "2026-10-04",
        topics: 1,
        replies: 0,
        posts_read: 10,
        minutes_read: 10,
      )
      expect(weeks[4]).to include(starts_on: "2026-11-01", topics: 0, replies: 1, posts_read: 5)
      expect(weeks[8]).not_to have_key(:future)
      expect(weeks[9]).to eq(starts_on: "2026-12-06", future: true)
      expect(payload.to_json).not_to match(/"(title|username|user_id)"/)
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
