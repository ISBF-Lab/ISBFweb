# frozen_string_literal: true

# name: isbf-workbench
# about: Controls member access to the workbench and its tools.
# version: 0.1.0
# authors: ISBF Lab
# required_version: 3.4.0

enabled_site_setting :isbf_workbench_enabled

after_initialize do
  require_relative "lib/isbf_workbench/controller_access"
  require_relative "lib/isbf_workbench/topic_access"

  # Anonymous pages include the site setting in their Ember bootstrap data.
  register_anonymous_cache_key(:isbfworkbench) { "1" }

  reloadable_patch do
    IsbfWorkbench::ControllerAccess.install
    IsbfWorkbench::TopicAccess.install
  end

  # rubocop:disable Discourse/Plugins/UsePluginInstanceOn -- The access check runs while the workbench is disabled.
  DiscourseEvent.on(:before_create_topic) do |topic, _creator|
    if !topic.private_message? && IsbfWorkbench::TopicAccess.closed_category?(topic.category_id)
      raise Discourse::InvalidAccess
    end
  end
  # rubocop:enable Discourse/Plugins/UsePluginInstanceOn
end
