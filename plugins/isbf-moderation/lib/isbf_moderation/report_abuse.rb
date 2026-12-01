# frozen_string_literal: true

module IsbfModeration
  module ReportAbuse
    ENABLED_SETTING = :isbf_report_abuse_enabled
    ERROR_KEY = "isbf_moderation.report_restricted"
    LOG_ACTION = "isbf_report_restriction"
    PLUGIN_NAME = "isbf-moderation"
    SCAN_KEY = "last_report_abuse_scan_at"
    MAX_BURST_WINDOW = 60.minutes
    MAX_BURST_THRESHOLD = 100

    def self.with_state(user)
      return yield(nil) if !user&.human? || user.staff?
      return yield(nil) unless (activation = enabled_at)

      ReportAbuseState.transaction(requires_new: true) do
        state =
          ReportAbuseState.find_or_create_by!(user_id: user.id) do |record|
            record.enabled_at = activation
          end
        state.lock!

        # A worker can wait on this row while an administrator changes the setting.
        activation = enabled_at
        state.reset_for(activation) if activation
        yield(activation ? state : nil)
      end
    end

    def self.time_left(state)
      now = Time.current
      expires_at = state&.restricted_until
      RateLimiter.time_left((expires_at - now).ceil) if expires_at && expires_at > now
    end

    def self.ensure_allowed!(state)
      return unless (wait = time_left(state))

      raise Discourse::InvalidAccess.new(
              nil,
              nil,
              custom_message: ERROR_KEY,
              custom_message_params: {
                time_left: wait,
              },
            )
    end

    def self.record_submission!(state, score)
      return if state.nil? || score.nil?

      now = Time.current
      # Keep enough history to apply a wider window or higher threshold at the next submission.
      retention_cutoff = (now - MAX_BURST_WINDOW).to_f
      reports = state.recent_reports.select { |_, submitted_at| submitted_at > retention_cutoff }
      reports[score.id.to_s] = now.to_f
      reports = reports.sort_by { |_, submitted_at| submitted_at }.last(MAX_BURST_THRESHOLD).to_h

      cutoff = (now - SiteSetting.isbf_report_abuse_burst_window_minutes.minutes).to_f
      count = reports.count { |_, submitted_at| submitted_at > cutoff }
      if count >= SiteSetting.isbf_report_abuse_burst_threshold
        expires_at = now + SiteSetting.isbf_report_abuse_burst_restriction_minutes.minutes
        state.update!(recent_reports: {}, burst_restricted_until: expires_at)
        log_restriction!(state, :burst, count, expires_at)
      else
        state.update!(recent_reports: reports)
      end
    end

    def self.scan!
      return unless enabled_at

      DistributedMutex.synchronize("isbf_report_abuse_scan") do
        next unless (activation = enabled_at)

        now = Time.current
        last_scan_at = PluginStore.get(PLUGIN_NAME, SCAN_KEY).to_f
        interval = SiteSetting.isbf_report_abuse_scan_interval_minutes.minutes
        next if last_scan_at >= activation.to_f && now.to_f - last_scan_at < interval

        scan_rejections!(activation, now)
        PluginStore.set(PLUGIN_NAME, SCAN_KEY, now.to_f)
      end
    end

    def self.enabled_at
      # Read the persisted switch and its timestamp together so every process uses the same cutoff.
      value, updated_at =
        SiteSetting.uncached { SiteSetting.where(name: ENABLED_SETTING).pick(:value, :updated_at) }
      updated_at if SiteSetting.type_supervisor.to_rb_value(ENABLED_SETTING, value)
    end
    private_class_method :enabled_at

    def self.scan_rejections!(activation, now)
      cutoff = [activation, now - SiteSetting.isbf_report_abuse_rejection_window_days.days].max
      rejected =
        ReviewableScore
          .disagreed
          .where(reviewed_at: cutoff..now, user_id: 1..)
          .where("reviewed_by_id > 0")
          .joins(:reviewable)
      scores =
        rejected.where(
          reviewables: {
            type: ReviewableFlaggedPost.sti_name,
          },
          reviewable_score_type: PostActionType.notify_flag_type_ids,
        )
      if defined?(::Chat::ReviewableMessage)
        scores =
          scores.or(rejected.where(reviewables: { type: ::Chat::ReviewableMessage.sti_name }))
      end

      threshold = SiteSetting.isbf_report_abuse_rejection_threshold
      candidates = scores.group(:user_id).having("COUNT(*) >= ?", threshold).select(:user_id)

      User
        .where(id: candidates, moderator: false, admin: false)
        .find_each do |user|
          with_state(user) do |state|
            next unless state && state.enabled_at == activation
            next if state.rejection_restricted_until && state.rejection_restricted_until > now

            rejections = scores.where(user_id: user.id)
            if state.rejections_counted_through
              rejections = rejections.where("reviewed_at > ?", state.rejections_counted_through)
            end
            count = rejections.count
            next if count < threshold

            expires_at = SiteSetting.isbf_report_abuse_rejection_restriction_hours.hours.from_now
            state.update!(rejection_restricted_until: expires_at, rejections_counted_through: now)
            log_restriction!(state, :rejection, count, expires_at)
          end
        end
    end
    private_class_method :scan_rejections!

    def self.log_restriction!(state, rule, count, expires_at)
      StaffActionLogger
        .new(Discourse.system_user)
        .log_custom(
          LOG_ACTION,
          subject: state.user.username,
          rule: rule,
          count: count,
          expires_at: expires_at.utc.iso8601,
        )
        .update!(target_user_id: state.user_id)
    end
    private_class_method :log_restriction!
  end
end
