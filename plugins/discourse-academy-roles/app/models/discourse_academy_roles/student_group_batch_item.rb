# frozen_string_literal: true

class DiscourseAcademyRoles::StudentGroupBatchItem < ActiveRecord::Base
  self.table_name = "academy_student_group_batch_items"

  belongs_to :batch, class_name: "DiscourseAcademyRoles::StudentGroupBatch"
  belongs_to :registration, class_name: "DiscourseAcademyRoles::StudentRegistration", optional: true
  belongs_to :user, class_name: "::User", optional: true
  belongs_to :source_item,
             class_name: "DiscourseAcademyRoles::StudentGroupBatchItem",
             optional: true

  def completed_steps
    steps.select { |step| step["state"] == "done" }
  end

  def retryable?
    %w[failed partial].include?(status) &&
      (steps.any? { |step| step["state"] == "pending" } || (batch.undo? && !display_restored))
  end

  def selectable?
    status == "ready"
  end

  def binding_matches?
    binding = DiscourseAcademyRoles::StudentRegistration.find_by(id: registration_id)
    binding && binding.student_number == student_number && binding.user_id == user_id &&
      binding.registered? && user_id && User.exists?(user_id)
  end

  def expected_snapshot
    after_snapshot.presence || before_snapshot
  end
end

# == Schema Information
#
# Table name: academy_student_group_batch_items
#
#  id               :bigint           not null, primary key
#  after_snapshot   :jsonb            not null
#  before_snapshot  :jsonb            not null
#  display_restored :boolean          default(FALSE), not null
#  position         :integer          not null
#  reason_code      :string           default(""), not null
#  selected         :boolean          default(FALSE), not null
#  status           :string           default("ready"), not null
#  steps            :jsonb            not null
#  student_number   :string(64)       not null
#  username         :string           default(""), not null
#  created_at       :datetime         not null
#  updated_at       :datetime         not null
#  batch_id         :bigint           not null
#  registration_id  :bigint
#  source_item_id   :bigint
#  user_id          :bigint
#
# Indexes
#
#  idx_academy_group_items_pending                            (batch_id,selected,status)
#  idx_academy_group_items_position                           (batch_id,position) UNIQUE
#  index_academy_student_group_batch_items_on_source_item_id  (source_item_id)
#  index_academy_student_group_batch_items_on_user_id         (user_id)
#
