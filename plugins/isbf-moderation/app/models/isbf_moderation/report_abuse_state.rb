# frozen_string_literal: true

module IsbfModeration
  class ReportAbuseState < ActiveRecord::Base
    self.table_name = "isbf_report_abuse_states"

    belongs_to :user

    def reset_for(activation)
      return if enabled_at == activation

      assign_attributes(
        enabled_at: activation,
        recent_reports: {
        },
        burst_restricted_until: nil,
        rejection_restricted_until: nil,
        rejections_counted_through: nil,
      )
    end

    def restricted_until
      [burst_restricted_until, rejection_restricted_until].compact.max
    end
  end
end

# == Schema Information
#
# Table name: isbf_report_abuse_states
#
#  id                         :bigint           not null, primary key
#  burst_restricted_until     :datetime
#  enabled_at                 :datetime         not null
#  recent_reports             :jsonb            not null
#  rejection_restricted_until :datetime
#  rejections_counted_through :datetime
#  created_at                 :datetime         not null
#  updated_at                 :datetime         not null
#  user_id                    :integer          not null
#
# Indexes
#
#  index_isbf_report_abuse_states_on_user_id  (user_id) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (user_id => users.id) ON DELETE => cascade
#
