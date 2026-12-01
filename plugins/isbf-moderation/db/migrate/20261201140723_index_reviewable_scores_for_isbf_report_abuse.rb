# frozen_string_literal: true

class IndexReviewableScoresForIsbfReportAbuse < ActiveRecord::Migration[8.1]
  disable_ddl_transaction!

  INDEX_NAME = "index_reviewable_scores_for_isbf_report_abuse"

  def up
    down
    add_index :reviewable_scores,
              %i[reviewed_at user_id],
              where: "status = 2 AND reviewed_by_id > 0",
              name: INDEX_NAME,
              algorithm: :concurrently
  end

  def down
    remove_index :reviewable_scores, name: INDEX_NAME, algorithm: :concurrently, if_exists: true
  end
end
