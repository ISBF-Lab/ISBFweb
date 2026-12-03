# frozen_string_literal: true

module ::IsbfWrapped
  module PublicPosts
    def self.scope
      Post
        .joins(topic: :category)
        .where(
          deleted_at: nil,
          hidden: false,
          post_type: Post.types[:regular],
          user_id: Population.content_authors.select(:id),
        )
        .where(topics: { archetype: Archetype.default, deleted_at: nil, visible: true })
        .where(categories: { read_restricted: false })
        .where.not(topic_id: Category.where.not(topic_id: nil).select(:topic_id))
    end
  end
end
