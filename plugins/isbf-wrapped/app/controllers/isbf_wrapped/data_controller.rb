# frozen_string_literal: true

module ::IsbfWrapped
  class DataController < ::ApplicationController
    requires_plugin PLUGIN_NAME
    requires_login

    prepend_before_action :prepare_report
    skip_before_action :preload_json, :initialize_application_layout_preloader

    rescue_from Redis::BaseError, with: :render_unavailable

    def community
      FetchCommunity.call(edition: @edition) do
        on_success do |payload:|
          # Rails drops the private directive from its normalized no-cache response.
          response.cache_control.merge!(no_cache: true, extras: ["private"])
          render json: payload
        end
        on_failure { render_unavailable }
      end
    end

    def me
      return head :forbidden if is_api? || is_user_api?
      return render_unavailable unless allow_reveal?

      FetchPersonal.call(edition: @edition, guardian:) do
        on_success { |payload:| render json: payload }
        on_failed_policy(:eligible_member) { head :forbidden }
        on_failure { render_unavailable }
      end
    end

    private

    def prepare_report
      response.headers["Cache-Control"] = "private, no-store"
      response.headers["X-Content-Type-Options"] = "nosniff"
      response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
      @edition = Edition.find(request.path_parameters[:year])
      head :not_found unless @edition
    end

    def allow_reveal?
      RateLimiter.new(
        current_user,
        "isbf-wrapped-personal-minute",
        5,
        1.minute,
        apply_limit_to_staff: true,
      ).performed! &&
        RateLimiter.new(
          current_user,
          "isbf-wrapped-personal-hour",
          SiteSetting.isbf_wrapped_personal_rate_limit_per_hour,
          1.hour,
          apply_limit_to_staff: true,
        ).performed!
    end

    def render_unavailable
      response.headers["Cache-Control"] = "private, no-store"
      render json: Report::UNAVAILABLE, status: :service_unavailable
    end
  end
end
