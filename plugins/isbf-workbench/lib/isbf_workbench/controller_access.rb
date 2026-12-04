# frozen_string_literal: true

module IsbfWorkbench
  module ControllerAccess
    PAGE_ACTIONS = {
      "isbf_calendar/pages" => "respond",
      "isbf_learning/library" => "page",
      "isbf_library/library" => "page",
      "isbf_careers/topics" => "page",
      "isbf_resume/pages" => "index",
      "isbf_alumni/alumni" => "page",
      "isbf_marketplace/products" => "page",
      "isbf_mbti/pages" => "index",
      "isbf_teamup/topics" => "page",
      "discourse_ai/ai_bot/conversations" => "index",
    }.freeze

    def self.install
      attach("IsbfCalendar::PagesController", only: :respond, if: :isbf_workbench_page?)
      attach("IsbfLearning::LibraryController")
      attach("IsbfCareers::TopicsController")
      attach("IsbfResume::BaseController")
      attach("IsbfAlumni::AlumniController")
      attach("IsbfMarketplace::ProductsController")
      attach("IsbfMbti::BaseController")
      attach("IsbfTeamup::TopicsController")
      if defined?(DiscourseAi::ForumAssistant::Configuration)
        attach(
          "DiscourseAi::AiBot::ConversationsController",
          only: :index,
          if: -> { DiscourseAi::ForumAssistant::Configuration.enforced? },
        )
        attach("DiscourseAi::AiBot::ForumAssistantController")
        attach("DiscourseAi::AiBot::ForumAssistantConversationsController")
      end
    end

    def self.attach(name, **options)
      controller = name.safe_constantize
      return unless controller

      controller.include(self)
      controller.prepend_before_action(:ensure_isbf_workbench_access, **options)
    end
    private_class_method :attach

    private

    def isbf_workbench_page?
      request.path.delete_prefix(Discourse.base_path).match?(%r{\A/isbf/workbench(?:\.[^/]+)?/?\z})
    end

    def ensure_isbf_workbench_access
      return if SiteSetting.isbf_workbench_enabled || existing_marketplace_post_image?

      response.cache_control[:no_store] = true
      format = request.format
      if PAGE_ACTIONS[controller_path] == action_name && (format.html? || format == Mime::ALL) &&
           !request.xhr? && (request.get? || request.head?)
        redirect_to path("/")
      else
        head :not_found
      end
    end

    def existing_marketplace_post_image?
      return false unless controller_path == "isbf_marketplace/products" && action_name == "image"

      image_id = params[:id]
      IsbfMarketplace::Images.valid_id?(image_id) &&
        IsbfMarketplace::Images.metadata(image_id)&.fetch(:bound)
    end
  end
end
