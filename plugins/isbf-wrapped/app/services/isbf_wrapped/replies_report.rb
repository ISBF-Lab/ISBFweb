# frozen_string_literal: true

module ::IsbfWrapped
  class RepliesReport
    def initialize(posts, members, minimum)
      @known_posts = posts.where(user_id: members.select(:id))
      @minimum = minimum
    end

    def payload
      rollup = DB.query(<<~SQL).first
        WITH known_posts AS NOT MATERIALIZED (
          #{@known_posts.select(:topic_id, :user_id, :created_at, :post_number).to_sql}
        ), first_replies AS (
          SELECT original.user_id AS author,
                 reply.user_id AS responder,
                 EXTRACT(EPOCH FROM (reply.created_at - original.created_at)) / 3600 AS hours
          FROM known_posts original
          LEFT JOIN LATERAL (
            SELECT candidate.user_id, candidate.created_at
            FROM known_posts candidate
            WHERE candidate.topic_id = original.topic_id
              AND candidate.post_number > 1
              AND candidate.user_id <> original.user_id
              AND candidate.created_at >= original.created_at
            ORDER BY candidate.created_at, candidate.post_number
            LIMIT 1
          ) reply ON true
          WHERE original.post_number = 1
        )
        SELECT COUNT(*) AS topics,
               COUNT(responder) AS answered,
               COUNT(DISTINCT author) FILTER (WHERE responder IS NOT NULL) AS answered_authors,
               COUNT(DISTINCT author) FILTER (WHERE responder IS NULL) AS unanswered_authors,
               COUNT(DISTINCT responder) AS responders,
               PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY hours) AS median_hours
        FROM first_replies
      SQL

      answered = rollup.answered_authors >= @minimum && rollup.responders >= @minimum
      reply_rate =
        if rollup.topics.positive? && (rollup.answered.zero? || answered) &&
             (rollup.answered == rollup.topics || rollup.unanswered_authors >= @minimum)
          rollup.answered.fdiv(rollup.topics).round(3)
        end

      { reply_rate:, median_first_reply_hours: answered ? rollup.median_hours&.round(2) : nil }
    end
  end
end
