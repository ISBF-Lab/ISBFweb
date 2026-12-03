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

require_relative "lib/isbf_wrapped/engine"
require_relative "lib/isbf_wrapped/edition"
require_relative "lib/isbf_wrapped/assets"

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
end
