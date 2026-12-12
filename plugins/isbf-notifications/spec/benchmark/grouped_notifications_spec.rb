# frozen_string_literal: true

require "rails_helper"

# Opt-in measurements. RSpec rolls the synthetic rows back after each example.
if ENV["ISBF_NOTIFICATIONS_BENCHMARK"] == "1"
  RSpec.describe IsbfNotifications::GroupedNotifications do
    fab!(:recipient, :user)
    fab!(:actor, :user)
    fab!(:category)

    def seed_notifications(count)
      DB.query_single(
        <<~SQL,
      WITH topics_created AS (
        INSERT INTO topics (title, slug, category_id, user_id, last_post_user_id, created_at, updated_at, bumped_at)
        SELECT 'Example ' || n, 'example', :category_id, :recipient_id, :actor_id, now(), now(), now()
        FROM generate_series(1, :count) n RETURNING id
      ), posts_created AS (
        INSERT INTO posts (topic_id, user_id, post_number, raw, cooked, created_at, updated_at, last_version_at)
        SELECT id, :actor_id, 1, 'reply', '<p>reply</p>', now(), now(), now() FROM topics_created
        RETURNING topic_id
      ), notices AS (
        INSERT INTO notifications (notification_type, user_id, topic_id, post_number, data, created_at, updated_at)
        SELECT :type, :recipient_id, topic_id, 1, :data, now(), now() FROM posts_created
        RETURNING topic_id
      )
      SELECT MAX(topic_id) FROM notices
    SQL
        count:,
        recipient_id: recipient.id,
        actor_id: actor.id,
        category_id: category.id,
        type: Notification.types[:replied],
        data: { username: actor.username, topic_title: "Example" }.to_json,
      ).first
    end

    def measure(count, operation)
      rows = 0
      posts = 0
      yield
      sql = ->(*args) { rows += args.last[:row_count].to_i }
      loaded = ->(*args) { posts += args.last[:record_count] if args.last[:class_name] == "Post" }
      ActiveSupport::Notifications.subscribed(sql, "sql.active_record") do
        ActiveSupport::Notifications.subscribed(loaded, "instantiation.active_record") { yield }
      end
      allocations = []
      samples =
        Array.new(20) do
          before = GC.stat(:total_allocated_objects)
          elapsed = Benchmark.realtime { yield }
          allocations << GC.stat(:total_allocated_objects) - before
          elapsed * 1000
        end
      puts [count, operation, rows, posts, allocations.sort[9], samples.sort[18].round(2)].join(",")
    end

    [100, 1000, 10_000].each do |count|
      it "measures the first group and detail pages for #{count} topics" do
        topic_id = seed_notifications(count)
        ActiveRecord::Base.uncached do
          measure(count, "groups") do
            page = described_class.new(recipient, recipient.guardian).groups
            raise "invalid group page" unless page[:groups].size == 20
          end
          measure(count, "details") do
            page =
              described_class.new(recipient, recipient.guardian).details(
                topic_id:,
                action: "replied",
              )
            raise "invalid detail page" unless page[:entries].one?
          end
        end
      end
    end
  end
end
