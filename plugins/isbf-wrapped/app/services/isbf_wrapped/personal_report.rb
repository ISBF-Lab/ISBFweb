# frozen_string_literal: true

module ::IsbfWrapped
  # The viewer's own year. Every field is a count or a date of the viewer's own public posts,
  # likes and visits; other people appear only as distinct-member counts, never by name or id.
  # Anonymous posts carry a pool account's user id, so they never reach this report.
  class PersonalReport < Report
    EXCLUDES = %w[anonymous_posts private_messages whispers].freeze
    CATEGORY_ROWS = 12

    attr_reader :user

    def initialize(edition, user, now: Time.current)
      super(edition, now:)
      @user = user
    end

    def payload
      own_posts = posts.where(user_id: user.id)
      topics, replies, first_post =
        own_posts.pick(
          Arel.sql("COUNT(*) FILTER (WHERE posts.post_number = 1)"),
          Arel.sql("COUNT(*) FILTER (WHERE posts.post_number > 1)"),
          Arel.sql("MIN(posts.created_at)"),
        )

      edition.header(as_of, "me").merge(
        has_posts: first_post.present?,
        first_post_on: first_post&.in_time_zone(edition.zone)&.to_date&.iso8601,
        first_post: optional(:first_post, fallback: nil) { first_post_details(own_posts) },
        topics:,
        replies:,
        likes: optional(:personal_likes) { likes(own_posts) },
        people: optional(:people) { people(own_posts) },
        visits: visits,
        reading: optional(:reading) { reading },
        hours: optional(:personal_hours) { hours(own_posts) },
        weekly: optional(:weekly) { weekly(own_posts) },
        top_category: optional(:top_category, fallback: nil) { top_category(own_posts) },
        categories: optional(:personal_categories) { categories(own_posts) },
        level: optional(:level, fallback: nil) { level },
        calendar: optional(:personal_calendar) { calendar },
        excludes: EXCLUDES,
        share: {
          available: false,
        },
      )
    end

    private

    def likes(own_posts)
      actors = Population.members
      given = likes_on(posts.where(user_id: actors.select(:id)), actors: actors.where(id: user.id))
      received = likes_on(own_posts, actors: actors.where.not(id: user.id))
      { given: given.count, received: received.count }
    end

    # Distinct members on the other side of the viewer's replies and likes. A reply goes to the
    # author of the post it answers, or to the topic's author when it answers the topic.
    def people(own_posts)
      others = Population.members.where.not(id: user.id)
      target = "COALESCE(posts.reply_to_user_id, topics.user_id)"
      replies = posts.where("posts.post_number > 1")

      {
        replied_to:
          own_posts
            .where("posts.post_number > 1")
            .where("#{target} IN (#{others.select(:id).to_sql})")
            .distinct
            .count(Arel.sql(target)),
        replied_by:
          replies
            .where(user_id: others.select(:id))
            .where("#{target} = ?", user.id)
            .distinct
            .count(:user_id),
        liked:
          likes_on(posts.where(user_id: others.select(:id)), actors: User.where(id: user.id))
            .joins(:post)
            .distinct
            .count("posts.user_id"),
        liked_by: likes_on(own_posts, actors: others).distinct.count(:user_id),
      }
    end

    def first_post_details(own_posts)
      created_at, post_number, name, slug =
        own_posts.order("posts.created_at ASC, posts.id ASC").pick(
          "posts.created_at",
          "posts.post_number",
          "categories.name",
          "categories.slug",
        )
      return unless created_at

      local = created_at.in_time_zone(edition.zone)
      {
        on: local.to_date.iso8601,
        kind: post_number == 1 ? "topic" : "reply",
        category: {
          name:,
          slug:,
        },
        hour: local.hour,
      }
    end

    def hours(own_posts)
      group = Arel.sql("EXTRACT(HOUR FROM #{local_post_time})::integer")
      counts = own_posts.group(group).count
      Array.new(24) { |hour| counts[hour] || 0 }
    end

    def visit_axis
      edition.launch_on..last_day
    end

    def visits
      visited = UserVisit.where(user_id: user.id, visited_at: visit_axis).pluck(:visited_at).to_set
      current = 0
      longest = 0
      last = nil
      bits =
        visit_axis.map do |date|
          if visited.include?(date)
            current += 1
            if current > longest
              longest = current
              last = date
            end
            "1"
          else
            current = 0
            "0"
          end
        end

      {
        days: visited.size,
        map: bits.join,
        longest_streak: {
          days: longest,
          from: last && (last - longest + 1).iso8601,
          to: last&.iso8601,
        },
      }
    end

    # Discourse records posts read and seconds read per visit day.
    def reading
      posts_read, seconds =
        UserVisit.where(user_id: user.id, visited_at: visit_axis).pick(
          Arel.sql("COALESCE(SUM(posts_read), 0)"),
          Arel.sql("COALESCE(SUM(time_read), 0)"),
        )
      { posts: posts_read.to_i, minutes: seconds.to_i / 60 }
    end

    # Seven-day weeks counted from the launch date, like the community series.
    def weekly(own_posts)
      start = edition.launch_on
      week = "(#{local_post_time}::date - #{quote(start)}::date) / 7"
      written =
        own_posts
          .where("posts.created_at >= ?", edition.midnight(start))
          .group(Arel.sql(week), Arel.sql("posts.post_number = 1"))
          .count
      visit_week = Arel.sql("(visited_at - #{quote(start)}::date) / 7")
      read =
        UserVisit
          .where(user_id: user.id, visited_at: visit_axis)
          .group(visit_week)
          .pluck(visit_week, Arel.sql("SUM(posts_read)"), Arel.sql("SUM(time_read)"))
          .to_h { |index, posts_read, seconds| [index, [posts_read.to_i, seconds.to_i]] }

      (start...edition.ends_on)
        .step(7)
        .with_index
        .map do |day, index|
          next { starts_on: day.iso8601, future: true } if edition.midnight(day) >= as_of

          posts_read, seconds = read[index] || [0, 0]
          {
            starts_on: day.iso8601,
            topics: written[[index, true]] || 0,
            replies: written[[index, false]] || 0,
            posts_read:,
            minutes_read: seconds / 60,
          }
        end
    end

    def top_category(own_posts)
      name, slug, topics =
        own_posts
          .where(post_number: 1)
          .group("categories.id", "categories.name", "categories.slug")
          .order(Arel.sql("COUNT(*) DESC, categories.id ASC"))
          .pick("categories.name", "categories.slug", Arel.sql("COUNT(*)"))
      { name:, slug:, topics: } if name
    end

    def categories(own_posts)
      own_posts
        .group("categories.id", "categories.name", "categories.slug")
        .order(Arel.sql("COUNT(*) DESC, categories.id ASC"))
        .limit(CATEGORY_ROWS)
        .pluck(
          "categories.name",
          "categories.slug",
          Arel.sql("COUNT(*) FILTER (WHERE posts.post_number = 1)"),
          Arel.sql("COUNT(*) FILTER (WHERE posts.post_number > 1)"),
        )
        .map { |name, slug, topics, replies| { name:, slug:, topics:, replies: } }
    end

    def level
      unless defined?(::DiscourseAcademyRoles::ActivityLevels) && SiteSetting.academy_roles_enabled
        return
      end

      levels = ::DiscourseAcademyRoles::ActivityLevels
      number = levels.level_number(user)
      configuration = levels::Current.configuration || levels::Configuration.current
      { number:, name: levels.level_name(user), count: configuration.levels.size }
    end

    def calendar
      additions = CalendarActivity.additions(edition, as_of)
      return UNAVAILABLE unless additions

      { official_events_added: additions.where(user_id: user.id).count }
    end
  end
end
