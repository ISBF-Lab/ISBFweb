# frozen_string_literal: true

# name: isbf-wrapped
# about: Member-only annual community and personal reports.
# version: 0.1.0
# authors: ISBF Lab
# required_version: 3.4.0

module ::IsbfWrapped
  PLUGIN_NAME = "isbf-wrapped"
  VERSION = 1
end

enabled_site_setting :isbf_wrapped_enabled

register_asset "stylesheets/isbf-wrapped-onebox.scss"
register_svg_icon "circle-notch"

require_relative "lib/isbf_wrapped/engine"
require_relative "lib/isbf_wrapped/edition"
require_relative "lib/isbf_wrapped/assets"
require_relative "lib/isbf_wrapped/onebox"

after_initialize do
  Discourse::Application.routes.prepend do
    year = { year: /20\d{2}/ }

    get "/wrapped" => "isbf_wrapped/pages#latest", :format => false
    get "/wrapped/static/*asset_path" => "isbf_wrapped/pages#asset", :format => false
    get "/wrapped/:year" => "isbf_wrapped/pages#show", :constraints => year, :format => false
    get "/wrapped/:year/community.json" => "isbf_wrapped/data#community",
        :constraints => year,
        :defaults => {
          format: :json,
        },
        :format => false
    post "/wrapped/:year/me.json" => "isbf_wrapped/data#me",
         :constraints => year,
         :defaults => {
           format: :json,
         },
         :format => false

    mount ::IsbfWrapped::Engine, at: "/isbf/wrapped"
  end

  Oneboxer.register_local_handler("isbf_wrapped/pages") do |url, route|
    IsbfWrapped::Onebox.card(url, route)
  end

  InlineOneboxer.register_local_handler("isbf_wrapped/pages") do |url, route|
    IsbfWrapped::Onebox.inline(url, route)
  end

  on(:site_setting_changed) do |name, _old_value, _new_value|
    if %i[isbf_wrapped_notify_years isbf_wrapped_enabled isbf_wrapped_years].include?(name)
      Jobs.enqueue(:isbf_wrapped_notify)
    end
  end
end
