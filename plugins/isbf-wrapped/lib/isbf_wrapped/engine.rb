# frozen_string_literal: true

module ::IsbfWrapped
  class Engine < ::Rails::Engine
    engine_name PLUGIN_NAME
    isolate_namespace IsbfWrapped
  end
end
