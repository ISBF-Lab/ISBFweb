# frozen_string_literal: true

class ReviewableIsbfLibraryDirectory < Reviewable
  include ReviewableActionBuilder

  def serializer
    ReviewableIsbfLibraryDirectorySerializer
  end

  def build_combined_actions(actions, guardian, _args)
    return unless pending? && can_review_target?(guardian)
    build_action(
      actions,
      :approve_directory,
      icon: "check",
      button_class: "btn-primary",
      source: "isbf_library",
    )
    build_action(actions, :reject_directory, icon: "xmark", source: "isbf_library")
  end

  def perform(performed_by, action_id, args = nil)
    IsbfLibrary::Catalog.synchronize { super }
  end

  def perform_approve_directory(performed_by, _args)
    entry =
      IsbfLibrary::Catalog.approve_locked(
        performed_by,
        kind: payload.fetch("kind"),
        name: payload.fetch("name"),
        category_id: payload["category_id"],
      )
    self.payload = payload.merge("directory_id" => entry.fetch("id"))
    create_result(:success, :approved)
  rescue IsbfLearning::StorageError
    create_result(:failure).tap do |result|
      result.errors = [I18n.t("isbf_library.directory_storage_error")]
    end
  end

  def perform_reject_directory(_performed_by, _args)
    create_result(:success, :rejected)
  end

  private

  def can_review_target?(guardian)
    guardian.is_staff? && IsbfLibrary.enabled? && category_id == IsbfLibrary.category_id &&
      category && guardian.can_see_category?(category) && !guardian.user.silenced? &&
      !guardian.user.suspended? && super
  end
end

# == Schema Information
#
# Table name: reviewables
#
#  id                      :bigint           not null, primary key
#  force_review            :boolean          default(FALSE), not null
#  latest_score            :datetime
#  payload                 :json
#  potential_spam          :boolean          default(FALSE), not null
#  potentially_illegal     :boolean          default(FALSE)
#  reject_reason           :text
#  reviewable_by_moderator :boolean          default(FALSE), not null
#  score                   :float            default(0.0), not null
#  status                  :integer          default("pending"), not null
#  target_type             :string
#  type                    :string           not null
#  type_source             :string           default("unknown"), not null
#  version                 :integer          default(0), not null
#  created_at              :datetime         not null
#  updated_at              :datetime         not null
#  category_id             :integer
#  created_by_id           :integer          not null
#  target_created_by_id    :integer
#  target_id               :integer
#  topic_id                :integer
#
# Indexes
#
#  idx_reviewables_score_desc_created_at_desc                  (score,created_at)
#  index_reviewables_on_reviewable_by_group_id                 (reviewable_by_group_id)
#  index_reviewables_on_status_and_created_at                  (status,created_at)
#  index_reviewables_on_status_and_score                       (status,score)
#  index_reviewables_on_status_and_type                        (status,type)
#  index_reviewables_on_target_created_by_id                   (target_created_by_id)
#  index_reviewables_on_target_id_where_post_type_eq_post      (target_id) WHERE ((target_type)::text = 'Post'::text)
#  index_reviewables_on_topic_id_and_status_and_created_by_id  (topic_id,status,created_by_id)
#  index_reviewables_on_type_and_target_id                     (type,target_id) UNIQUE
#
