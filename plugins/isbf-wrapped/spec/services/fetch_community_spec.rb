# frozen_string_literal: true

require "rails_helper"

RSpec.describe IsbfWrapped::FetchCommunity do
  before do
    SiteSetting.isbf_wrapped_enabled = true
    freeze_time Time.utc(2026, 12, 3, 10)
  end

  fab!(:large_category, :category)
  fab!(:medium_category, :category)
  fab!(:small_category, :category)

  let(:edition) { IsbfWrapped::Edition.find("2026") }

  describe ".call" do
    it "counts imported public content at launch and keeps it outside the annual totals" do
      Fabricate
        .times(5, :user, created_at: Time.utc(2025, 12, 1))
        .each do |author|
          Fabricate(:post, user: author, created_at: Time.utc(2025, 12, 31, 15, 30))
        end
      Fabricate(:post, created_at: Time.utc(2026, 10, 4, 16))

      payload = described_class.call(edition:)[:payload]

      expect(payload[:launch_day]).to include(topics: 5, posts: 5)
      expect(payload[:content]).to include(topics: 1, replies: 0)
    end

    it "merges the small category with another group when the total would disclose it" do
      authors = Fabricate.times(6, :user, created_at: 2.months.ago)
      { large_category => 6, medium_category => 5, small_category => 3 }.each do |category, size|
        authors
          .first(size)
          .each do |author|
            Fabricate(
              :post,
              user: author,
              topic: Fabricate(:topic, category:, user: author),
              created_at: 1.hour.ago,
            )
          end
      end
      result = described_class.call(edition:)

      expect(result).to run_successfully
      payload = result[:payload]
      expect(payload.dig(:content, :topics)).to eq(14)
      expect(payload.dig(:categories, :rows)).to eq(
        [
          { name: large_category.name, slug: large_category.slug, topics: 6, share: 0.429 },
          { name: "其他", slug: nil, topics: 8, share: 0.571, other: true },
        ],
      )
      expect(payload[:hours].find { |bucket| bucket[:from] == 16 }).to eq(
        from: 16,
        to: 20,
        share: 1.0,
        suppressed: false,
      )
    end

    it "suppresses a complementary hour and week when a lone cell has low support" do
      authors = Fabricate.times(5, :user, created_at: 3.months.ago)
      authors.each { |author| Fabricate(:post, user: author, created_at: Time.utc(2026, 10, 8, 2)) }
      Fabricate(:post, user: authors.first, created_at: Time.utc(2026, 10, 16, 14))

      payload = described_class.call(edition:)[:payload]

      expect(payload[:content]).to include(topics: 6)
      expect(payload[:hours].pluck(:share)).to all(be_nil)
      expect(payload[:series].first(2)).to eq(
        [
          { starts_on: "2026-10-04", posts: nil, suppressed: true },
          { starts_on: "2026-10-11", posts: nil, suppressed: true },
        ],
      )
    end

    it "uses the first eligible reply by someone other than the author" do
      authors = Fabricate.times(5, :user, created_at: 3.months.ago)
      opened = Time.utc(2026, 10, 6, 8)
      authors
        .zip(authors.rotate)
        .each do |author, responder|
          original = Fabricate(:post, user: author, created_at: opened)
          Fabricate(:post, user: author, topic: original.topic, created_at: opened + 30.minutes)
          Fabricate(:post, user: responder, topic: original.topic, created_at: opened + 2.hours)
        end

      payload = described_class.call(edition:)[:payload]

      expect(payload[:replies]).to include(
        reply_rate: 1.0,
        median_first_reply_hours: 2.0,
        topics: 5,
      )
      expect(payload[:replies][:waits]).to eq(
        [
          { from: 0, to: 1, topics: 0, share: 0.0 },
          { from: 1, to: 6, topics: 5, share: 1.0 },
          { from: 6, to: 24, topics: 0, share: 0.0 },
          { from: 24, to: 72, topics: 0, share: 0.0 },
          { from: 72, to: nil, topics: 0, share: 0.0 },
        ],
      )
    end

    it "merges a wait range answered by too few members into its neighbour" do
      opened = Time.utc(2026, 10, 6, 8)
      authors = Fabricate.times(7, :user, created_at: 3.months.ago)
      responders = Fabricate.times(5, :user, created_at: 3.months.ago)
      authors.each_with_index do |author, index|
        original = Fabricate(:post, user: author, created_at: opened)
        wait = index < 5 ? 20.minutes : 30.hours
        Fabricate(
          :post,
          user: responders[index % 5],
          topic: original.topic,
          created_at: opened + wait,
        )
      end

      replies = described_class.call(edition:)[:payload][:replies]

      expect(replies[:waits]).to eq(
        [{ from: 0, to: 72, topics: 7, share: 1.0 }, { from: 72, to: nil, topics: 0, share: 0.0 }],
      )
    end

    it "shows how many members replied only when neither side of the split is small" do
      opened = Time.utc(2026, 10, 6, 8)
      authors = Fabricate.times(5, :user, created_at: 3.months.ago)
      responders = Fabricate.times(5, :user, created_at: 3.months.ago)
      authors
        .zip(responders)
        .each do |author, responder|
          original = Fabricate(:post, user: author, created_at: opened)
          Fabricate(:post, user: responder, topic: original.topic, created_at: opened + 1.hour)
        end

      expect(described_class.call(edition:)[:payload][:replies][:responders]).to eq(5)
    end

    it "hides the number of members who replied when it is below the minimum" do
      opened = Time.utc(2026, 10, 6, 8)
      authors = Fabricate.times(5, :user, created_at: 3.months.ago)
      responders = Fabricate.times(4, :user, created_at: 3.months.ago)
      Fabricate.times(5, :user, created_at: 3.months.ago)
      authors.each_with_index do |author, index|
        original = Fabricate(:post, user: author, created_at: opened)
        Fabricate(
          :post,
          user: responders[index % 4],
          topic: original.topic,
          created_at: opened + 1.hour,
        )
      end

      replies = described_class.call(edition:)[:payload][:replies]

      expect(replies[:responders]).to be_nil
      expect(replies[:waits]).to be_nil
    end

    it "excludes ineligible users and hidden content while counting public pool posts anonymously" do
      author = Fabricate(:user, created_at: 3.months.ago)
      pool_user = Fabricate(:user, created_at: 3.months.ago)
      Fabricate(:wrapped_pool_account, user: pool_user)
      staged = Fabricate(:user, staged: true, created_at: 3.months.ago)
      restricted = Fabricate(:private_category, group: Group[:staff])
      definition = Fabricate(:category_with_definition, user: author).topic
      definition.first_post.update_columns(user_id: author.id, created_at: 1.month.ago)

      post = Fabricate(:post, user: author, created_at: 1.month.ago)
      Fabricate(:post, user: pool_user, topic: post.topic, created_at: 1.month.ago)
      Fabricate(
        :post,
        user: author,
        topic: post.topic,
        post_type: Post.types[:whisper],
        created_at: 1.month.ago,
      )
      Fabricate(
        :post,
        user: author,
        topic: post.topic,
        post_type: Post.types[:small_action],
        created_at: 1.month.ago,
      )
      Fabricate(:post, user: author, hidden: true, created_at: 1.month.ago)
      Fabricate(:post, user: author, deleted_at: 1.day.ago, created_at: 1.month.ago)
      Fabricate(:post, user: staged, created_at: 1.month.ago)
      Fabricate(:post, user: Discourse.system_user, created_at: 1.month.ago)
      Fabricate(
        :post,
        user: author,
        topic: Fabricate(:topic, category: restricted),
        created_at: 1.month.ago,
      )
      Fabricate(
        :post,
        user: author,
        topic: Fabricate(:private_message_topic, user: author),
        created_at: 1.month.ago,
      )

      members = described_class.call(edition:)[:payload]

      expect(members[:content]).to eq(topics: 1, replies: 1, likes: 0)
      expect(members[:hours].pluck(:share)).to all(be_nil)
      expect(
        IsbfWrapped::Population.members.where(id: [author.id, pool_user.id, staged.id]).pluck(:id),
      ).to eq([author.id])
    end

    it "returns an unavailable section when the first reply query fails" do
      DB.expects(:query).with(regexp_matches(/WITH known_posts AS/)).raises(PG::ConnectionBad)

      payload = described_class.call(edition:)[:payload]

      expect(payload[:replies]).to eq(status: "unavailable")
      expect(payload[:content]).to include(topics: 0, replies: 0)
      expect(payload[:hours].size).to eq(6)
      expect(
        Discourse.cache.read(
          "isbf_wrapped:community:v1r#{IsbfWrapped::Cache::REVISION}:2026:k5:t0",
        ),
      ).to be_nil
    end

    it "counts currently published guides first published in the edition" do
      freeze_time Time.utc(2025, 12, 31, 15)
      Fabricate(:published_isbf_guide)
      freeze_time Time.utc(2026, 10, 5)
      Fabricate(:published_isbf_guide)
      Fabricate(:isbf_guide)
      freeze_time Time.utc(2026, 12, 3, 10)

      payload = described_class.call(edition:)[:payload]

      expect(payload[:guides]).to eq(published: 1)
    end
  end

  it "selects the configured resolutions at the membership cutoffs" do
    tiers = [0, 299, 300, 2999, 3000].map { |count| edition.tier_for(count) }

    expect(tiers.map { |tier| [tier.hour_bins, tier.series, tier.category_limit] }).to eq(
      [[6, "week", 6], [6, "week", 6], [12, "week", nil], [12, "week", nil], [24, "day", nil]],
    )
  end
end
