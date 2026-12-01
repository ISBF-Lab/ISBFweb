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
