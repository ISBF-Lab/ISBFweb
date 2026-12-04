# frozen_string_literal: true

module ::IsbfWrapped
  class RepliesReport
    # First-reply waits in hours: [0,1) [1,6) [6,24) [24,72) [72,∞).
    WAIT_EDGES = [0, 1, 6, 24, 72].freeze

    def initialize(posts, members, minimum)
      @known_posts = posts.where(user_id: members.select(:id))
      @members = members
      @minimum = minimum
    end

    def payload
      rollup = DB.query(<<~SQL).first
        #{first_replies_sql}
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

      {
        reply_rate:,
        median_first_reply_hours: answered ? rollup.median_hours&.round(2) : nil,
        topics: rollup.topics,
        responders: Suppression.member_partition(@members.count, rollup.responders, @minimum),
        waits: answered && rollup.answered.positive? ? waits(rollup.answered) : nil,
      }
    end

    private

    def first_replies_sql
      <<~SQL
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
      SQL
    end

    # A range is shown only when it is empty or its topics come from at least `minimum` distinct
    # authors and were answered by at least `minimum` distinct responders. A range short of that
    # merges with its smaller non-empty neighbour until every range is supported; a single
    # unsupported range means no ranges at all.
    def waits(answered)
      n = WAIT_EDGES.size
      bucket =
        "CASE #{WAIT_EDGES.each_with_index.drop(1).map { |edge, i| "WHEN hours < #{edge} THEN #{i - 1}" }.join(" ")} ELSE #{n - 1} END"
      spans = (0...n).flat_map { |i| (i...n).map { |j| [i, j] } }
      columns =
        spans.flat_map do |i, j|
          filter = "FILTER (WHERE bucket BETWEEN #{i} AND #{j})"
          [
            "COUNT(*) #{filter}",
            "COUNT(DISTINCT author) #{filter}",
            "COUNT(DISTINCT responder) #{filter}",
          ]
        end
      row = DB.query_array(<<~SQL).first
        #{first_replies_sql}
        SELECT #{columns.join(", ")}
        FROM (SELECT author, responder, #{bucket} AS bucket FROM first_replies WHERE responder IS NOT NULL) answered
      SQL
      stats = spans.each_with_index.to_h { |span, k| [span, row[k * 3, 3]] }
      supported = ->(span) do
        stats[span][0].zero? || (stats[span][1] >= @minimum && stats[span][2] >= @minimum)
      end

      ranges = (0...n).map { |i| [i, i] }
      while (index = ranges.index { |span| !supported.(span) })
        return if ranges.size == 1

        neighbours = [index - 1, index + 1].select { |i| i >= 0 && i < ranges.size }
        filled = neighbours.select { |i| stats[ranges[i]][0].positive? }
        other = (filled.presence || neighbours).min_by { |i| [stats[ranges[i]][0], i] }
        a, b = [index, other].minmax
        ranges[a..b] = [[ranges[a][0], ranges[b][1]]]
      end

      ranges.map do |i, j|
        count = stats[[i, j]][0]
        {
          from: WAIT_EDGES[i],
          to: WAIT_EDGES[j + 1],
          topics: count,
          share: count.fdiv(answered).round(3),
        }
      end
    end
  end
end
