# frozen_string_literal: true

module ::IsbfWrapped
  class CommunityReport < Report
    attr_reader :minimum, :tier

    def initialize(edition, now: Time.current)
      super
      @minimum = SiteSetting.isbf_wrapped_min_cell_size
      @members = Population.members.where("users.created_at < ?", as_of)
      @member_count = @members.count
      @tier = edition.tier_for(@member_count)
    end

    def payload
      post_counts = posts.group(Arel.sql("posts.post_number = 1")).count

      edition.header(as_of, "community").merge(
        min_cell_size: minimum,
        resolution: {
          hour_bins: tier.hour_bins,
          series: tier.series,
        },
        members: {
          total: @member_count,
          joined_in_year: optional(:joined_in_year, fallback: nil) { joined_in_year },
          active_30d: optional(:active_30d, fallback: nil) { active_members },
        },
        launch_day: optional(:launch_day) { launch_day },
        content: {
          topics: post_counts.fetch(true, 0),
          replies: post_counts.fetch(false, 0),
          likes: optional(:likes, fallback: nil) { likes_on(posts).count },
        },
        replies: optional(:replies) { RepliesReport.new(posts, @members, minimum).payload },
        hours: optional(:hours) { hours },
        series: optional(:series) { series },
        categories: optional(:categories) { categories },
        calendar: optional(:calendar, fallback: { official_events: nil }) { calendar },
        guides: optional(:guides) { guides },
      )
    end

    def with_calendar_snapshot(payload)
      calendar =
        payload.fetch(:calendar).merge(
          added_to_calendar:
            optional(:calendar_snapshot, fallback: nil) do
              CalendarSnapshot.value(edition, as_of: payload.fetch(:as_of), minimum:)
            end,
        )
      payload.merge(calendar:)
    end

    private

    def joined_in_year
      count = @members.where(created_at: window).count
      Suppression.member_partition(@member_count, count, minimum)
    end

    def active_members
      start_day = [last_day - 29, edition.starts_on].max
      count =
        UserVisit
          .where(user_id: @members.select(:id), visited_at: start_day..last_day)
          .distinct
          .count(:user_id)
      Suppression.member_partition(@member_count, count, minimum)
    end

    def launch_day
      return UNAVAILABLE if as_of < edition.midnight(edition.launch_on)

      close = [edition.midnight(edition.launch_on + 1), as_of].min
      launch_members = @members.where("users.created_at < ?", close).count
      launch_posts = PublicPosts.scope.where("posts.created_at < ?", close)
      launch_topics = launch_posts.where(post_number: 1)

      {
        members: Suppression.member_partition(@member_count, launch_members, minimum),
        topics: supported_post_count(launch_topics),
        posts: supported_post_count(launch_posts),
      }
    end

    def supported_post_count(scope)
      count, authors = scope.joins(member_join).pick(count_sql, support_sql)
      count if count.zero? || authors >= minimum
    end

    def hours
      span = 24 / tier.hour_bins
      group = "EXTRACT(HOUR FROM #{local_post_time})::integer / #{span}"
      buckets = grouped_posts(posts, group)
      total = buckets.sum(&:count)
      visible = visible_posts(buckets, posts, group)

      Array.new(tier.hour_bins) do |index|
        count = visible[index]&.count
        {
          from: index * span,
          to: (index + 1) * span,
          share: share(count, total),
          suppressed: !count,
        }
      end
    end

    def series
      stride = tier.series == "day" ? 1 : 7
      start = edition.launch_on
      scope = posts.where("posts.created_at >= ?", edition.midnight(start))
      group = "(#{local_post_time}::date - #{quote(start)}::date) / #{stride}"
      visible = visible_posts(grouped_posts(scope, group), scope, group)

      (start...edition.ends_on)
        .step(stride)
        .with_index
        .map do |day, index|
          row = { starts_on: day.iso8601, posts: visible[index]&.count }
          if edition.midnight(day) >= as_of
            row[:future] = true
          elsif row[:posts].nil?
            row[:suppressed] = true
          end
          row
        end
    end

    def categories
      scope = posts.where(post_number: 1)
      buckets = grouped_posts(scope, "categories.id")
      total = buckets.sum(&:count)
      visible =
        buckets
          .select { |bucket| bucket.support >= minimum }
          .sort_by { |bucket| [-bucket.count, bucket.key] }
      visible = visible.first(tier.category_limit) if tier.category_limit
      other = buckets - visible

      if other.any?
        supported = distinct_support(scope, "categories.id", other.map(&:key)) >= minimum
        if !supported && visible.any?
          other << visible.pop
          supported = true
        end

        count = other.sum(&:count) if supported
        other_row = {
          name: "其他",
          slug: nil,
          topics: count,
          share: share(count, total),
          other: true,
        }
        other_row[:suppressed] = true unless supported
      end

      names =
        Category.where(id: visible.map(&:key), read_restricted: false).pluck(:id, :name, :slug)
      attributes = names.to_h { |id, name, slug| [id, { name:, slug: }] }
      rows =
        visible.filter_map do |bucket|
          attributes[bucket.key]&.merge(topics: bucket.count, share: share(bucket.count, total))
        end
      rows << other_row if other_row
      { merged: other.size, rows: }
    end

    def calendar
      source = CalendarActivity.official_events(as_of)
      { official_events: source&.where(starts_at: window)&.count }
    end

    def guides
      return UNAVAILABLE unless defined?(::IsbfGuides::Guide) && SiteSetting.isbf_guides_enabled

      { published: ::IsbfGuides::Guide.published.where(first_published_at: window).count }
    end

    def visible_posts(buckets, scope, group)
      Suppression
        .visible_buckets(buckets, minimum) { |keys| distinct_support(scope, group, keys) }
        .index_by(&:key)
    end

    def grouped_posts(scope, group)
      expression = Arel.sql(group)
      scope
        .joins(member_join)
        .group(expression)
        .pluck(expression, count_sql, support_sql)
        .map { |key, count, support| Suppression::Bucket.new(key, count, support) }
    end

    def distinct_support(scope, group, keys)
      scope
        .where("(#{group}) IN (?)", keys)
        .where(user_id: @members.select(:id))
        .distinct
        .count(:user_id)
    end

    def member_join
      "LEFT JOIN (#{@members.select(:id).to_sql}) AS wrapped_members ON wrapped_members.id = posts.user_id"
    end

    def count_sql
      Arel.sql("COUNT(*)")
    end

    def support_sql
      Arel.sql("COUNT(DISTINCT wrapped_members.id)")
    end

    def local_post_time
      "(posts.created_at AT TIME ZONE 'UTC' AT TIME ZONE #{quote(edition.timezone)})"
    end

    def quote(value)
      Post.connection.quote(value)
    end

    def share(count, total)
      count.fdiv(total).round(3) if count && total.positive?
    end
  end
end
