# frozen_string_literal: true

class CreateIsbfReportAbuseStates < ActiveRecord::Migration[8.1]
  def change
    create_table :isbf_report_abuse_states do |t|
      t.integer :user_id, null: false
      t.datetime :enabled_at, null: false
      t.datetime :burst_restricted_until
      t.datetime :rejection_restricted_until
      t.datetime :rejections_counted_through
      t.jsonb :recent_reports, default: {}, null: false

      t.timestamps
      t.index :user_id, unique: true
      t.foreign_key :users, on_delete: :cascade
    end
  end
end
