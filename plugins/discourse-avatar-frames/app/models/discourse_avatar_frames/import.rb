# frozen_string_literal: true

module DiscourseAvatarFrames
  class Import < ActiveRecord::Base
    self.table_name = "discourse_avatar_frames_imports"

    belongs_to :frame, class_name: "DiscourseAvatarFrames::Frame"
    belongs_to :created_by, class_name: "::User"

    validates :status, inclusion: { in: %w[queued processing completed failed] }

    def finished?
      %w[completed failed].include?(status)
    end

    def self.from_csv(frame:, actor:, file:)
      csv = CsvRecipients.new(file)
      create(
        frame:,
        created_by: actor,
        user_ids: csv.user_ids,
        matched_count: csv.user_ids.length,
        unmatched_count: csv.unmatched_entries.length,
        unmatched_entries: csv.unmatched_entries.first(100),
        duplicate_count: csv.duplicate_count,
      )
    end
  end
end

# == Schema Information
#
# Table name: discourse_avatar_frames_imports
#
#  id                :bigint           not null, primary key
#  duplicate_count   :integer          default(0), not null
#  failed_count      :integer          default(0), not null
#  failures          :jsonb            not null
#  granted_count     :integer          default(0), not null
#  matched_count     :integer          default(0), not null
#  processed_count   :integer          default(0), not null
#  skipped_count     :integer          default(0), not null
#  status            :string(16)       default("queued"), not null
#  unmatched_count   :integer          default(0), not null
#  unmatched_entries :jsonb            not null
#  user_ids          :jsonb            not null
#  created_at        :datetime         not null
#  updated_at        :datetime         not null
#  created_by_id     :bigint           not null
#  frame_id          :bigint           not null
#
# Indexes
#
#  index_discourse_avatar_frames_imports_on_frame_id  (frame_id)
#
