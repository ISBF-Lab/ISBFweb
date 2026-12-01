# frozen_string_literal: true

module IsbfModeration
  module PostActionReportAbuse
    def perform
      return super unless flagging_post? && check_report_abuse? && @post&.persisted?

      ReportAbuse.with_state(@created_by) do |state|
        next super() unless state

        if (wait = ReportAbuse.time_left(state))
          denied = ::PostActionCreator::CreateResult.new
          denied.forbidden = true
          denied.add_error(I18n.t(ReportAbuse::ERROR_KEY, time_left: wait))
          next denied
        end

        # Severe reports and their review actions also lock the post before the reviewable.
        @post.with_lock do
          Notifications.defer(post: @post) do
            result = super()
            ReportAbuse.record_submission!(state, result.reviewable_score) if result.success?
            result
          end
        end
      end
    end

    private

    def check_report_abuse?
      true
    end
  end

  module ChatReportAbuse
    def flag_message(chat_message, guardian, flag_type_id, opts = {})
      return super if flag_type_id == ReviewableScore.types[:notify_user]

      ReportAbuse.with_state(guardian.user) do |state|
        next super(chat_message, guardian, flag_type_id, opts) unless state

        ReportAbuse.ensure_allowed!(state)
        result = super(chat_message, guardian, flag_type_id, opts)
        ReportAbuse.record_submission!(state, result[:reviewable_score]) if result[:success]
        result
      end
    end
  end

  module ChatReportAbuseRequest
    def create
      super
    rescue RateLimiter::LimitExceeded => error
      if error.type == "flag_chat_message" &&
           params[:flag_type_id].to_s.to_i != ReviewableScore.types[:notify_user]
        ReportAbuse.with_state(current_user) { |state| ReportAbuse.ensure_allowed!(state) }
      end
      raise
    end
  end
end
