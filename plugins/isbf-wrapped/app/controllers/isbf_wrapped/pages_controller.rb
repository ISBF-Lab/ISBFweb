# frozen_string_literal: true

module ::IsbfWrapped
  class PagesController < ::ApplicationController
    requires_plugin PLUGIN_NAME
    requires_login

    prepend_before_action :prepare_wrapped_page
    skip_before_action :preload_json, :initialize_application_layout_preloader, :check_xhr
    skip_after_action :verify_same_origin_request, only: :asset

    CONTENT_SECURITY_POLICY = [
      "default-src 'none'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self'",
      "font-src 'self'",
      "connect-src 'self'",
      "base-uri 'none'",
      "form-action 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
    ].join("; ").freeze

    def latest
      redirect_to path("/wrapped/#{@edition.year}")
    end

    def show
      response.headers["Content-Security-Policy"] = CONTENT_SECURITY_POLICY
      asset = Assets.find("index.html")
      return head :service_unavailable unless asset

      send_file asset.fetch(:file), type: asset.fetch(:type), disposition: :inline
    end

    def asset
      asset = Assets.find("static/#{request.path_parameters[:asset_path]}")
      return head :not_found unless asset

      response.headers["Cache-Control"] = "private, max-age=31536000, immutable"
      send_file asset.fetch(:file), type: asset.fetch(:type), disposition: :inline
    end

    private

    def prepare_wrapped_page
      response.headers["Cache-Control"] = "no-store"
      response.headers["X-Content-Type-Options"] = "nosniff"
      response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
      return head :not_found unless SiteSetting.isbf_wrapped_enabled

      if action_name == "asset"
        head :not_found unless current_user && Edition.latest
      else
        @edition =
          (
            if action_name == "latest"
              Edition.latest
            else
              Edition.find(request.path_parameters[:year])
            end
          )
        return head :not_found unless @edition

        redirect_to_login if request.format.html? && !current_user
      end
    end
  end
end
