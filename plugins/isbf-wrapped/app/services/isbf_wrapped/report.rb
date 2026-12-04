# frozen_string_literal: true

module ::IsbfWrapped
  class Report
    UNAVAILABLE = { status: "unavailable" }.freeze

    attr_reader :edition, :now, :as_of

    def initialize(edition, now: Time.current)
      @edition = edition
      @now = now
      @as_of = [now, edition.ends_at].min
      @complete = true
    end

    def complete?
      @complete
    end

    private

    def window
      edition.starts_at...as_of
    end

    def last_day
      [as_of.in_time_zone(edition.zone).to_date, edition.ends_on - 1].min
    end

    def posts
      PublicPosts.scope.where(created_at: window)
    end

    def likes_on(posts, actors: Population.content_authors)
      PostAction.where(
        post_action_type_id: PostActionType::LIKE_POST_ACTION_ID,
        deleted_at: nil,
        post_id: posts.select(:id),
        user_id: actors.select(:id),
        created_at: window,
      )
    end

    def local_post_time
      "(posts.created_at AT TIME ZONE 'UTC' AT TIME ZONE #{quote(edition.timezone)})"
    end

    def quote(value)
      Post.connection.quote(value)
    end

    def optional(section, fallback: UNAVAILABLE)
      yield
    rescue StandardError => e
      @complete = false
      Rails.logger.warn("Wrapped #{edition.year} #{section} unavailable (#{e.class})")
      fallback
    end
  end
end
