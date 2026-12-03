# frozen_string_literal: true

module ::IsbfWrapped
  class PersonalReport < Report
    EXCLUDES = %w[anonymous_posts private_messages whispers].freeze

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
        topics:,
        replies:,
        likes: optional(:personal_likes) { likes(own_posts) },
        visits: visits,
        top_category: optional(:top_category, fallback: nil) { top_category(own_posts) },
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

    def visits
      axis = edition.launch_on..last_day
      visited = UserVisit.where(user_id: user.id, visited_at: axis).pluck(:visited_at).to_set
      current = 0
      longest = 0
      last = nil
      bits =
        axis.map do |date|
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

    def top_category(own_posts)
      name, slug, topics =
        own_posts
          .where(post_number: 1)
          .group("categories.id", "categories.name", "categories.slug")
          .order(Arel.sql("COUNT(*) DESC, categories.id ASC"))
          .pick("categories.name", "categories.slug", Arel.sql("COUNT(*)"))
      { name:, slug:, topics: } if name
    end

    def level
      unless defined?(::DiscourseAcademyRoles::ActivityLevels) && SiteSetting.academy_roles_enabled
        return
      end

      levels = ::DiscourseAcademyRoles::ActivityLevels
      { number: levels.level_number(user), name: levels.level_name(user) }
    end

    def calendar
      additions = CalendarActivity.additions(edition, as_of)
      return UNAVAILABLE unless additions

      { official_events_added: additions.where(user_id: user.id).count }
    end
  end
end
