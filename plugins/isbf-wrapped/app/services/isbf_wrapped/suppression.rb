# frozen_string_literal: true

module ::IsbfWrapped
  module Suppression
    Bucket = Data.define(:key, :count, :support)

    def self.visible_buckets(buckets, minimum)
      visible, hidden = buckets.partition { |bucket| bucket.support >= minimum }
      return visible if hidden.empty? || visible.empty?
      return visible if hidden.size > 1 && yield(hidden.map(&:key)) >= minimum

      visible.delete(visible.min_by { |bucket| [bucket.count, bucket.key] })
      visible
    end

    def self.member_partition(total, count, minimum)
      count if [count, total - count].none? { |size| size.positive? && size < minimum }
    end
  end
end
