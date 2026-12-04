# frozen_string_literal: true

module IsbfWorkbench
  module TopicAccess
    CATEGORY_SETTINGS = %i[
      isbf_learning_category_id
      isbf_library_category_id
      isbf_careers_category_id
      isbf_marketplace_category_id
      isbf_teamup_category_id
    ].freeze

    module ClassifiedFilter
      def filter(topics, ...)
        return topics.none unless SiteSetting.isbf_workbench_enabled

        super
      end
    end

    def self.install
      Guardian.prepend(self)
      %w[IsbfCareers IsbfMarketplace IsbfTeamup].each do |name|
        name.safe_constantize&.singleton_class&.prepend(ClassifiedFilter)
      end
    end

    def self.closed_category?(category)
      return false if SiteSetting.isbf_workbench_enabled

      category_id = category.is_a?(Category) ? category.id : category.to_i
      category_id.positive? &&
        CATEGORY_SETTINGS.any? { |setting| SiteSetting.try(setting).to_i == category_id }
    end

    def can_create_topic_on_category?(category)
      !TopicAccess.closed_category?(category) && super
    end

    def can_move_topic_to_category?(category)
      !TopicAccess.closed_category?(category) && super
    end
  end
end
