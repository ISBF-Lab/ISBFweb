# frozen_string_literal: true

module IsbfCalendar
  class PublicationConflict < StandardError
  end

  OFFICIAL_ITEMS_FIELD = "isbf_official_calendar_items"
  TIMEZONE = "Asia/Shanghai"
  MAX_OFFICIAL_ITEMS = 20
  MAX_PAYLOAD_BYTES = 32_768

  def self.official_category_id
    return unless defined?(DiscourseAcademyRoles) && SiteSetting.academy_roles_enabled?
    id = SiteSetting.academy_official_category.to_i
    id if id.positive?
  end

  def self.official_topic?(topic)
    official_category_id && topic.category_id == official_category_id &&
      topic.archetype == Archetype.default
  end

  def self.parse_official_items(value, editing: false)
    if value.is_a?(String)
      raise Discourse::InvalidParameters if value.bytesize > MAX_PAYLOAD_BYTES
      value = JSON.parse(value)
    end
    if editing && value.is_a?(Hash)
      value = value.with_indifferent_access
      digest = value[:base_digest]
      raise Discourse::InvalidParameters.new(OFFICIAL_ITEMS_FIELD) unless digest.is_a?(String)
      value = value[:items]
    end
    unless value.is_a?(Array) && value.size <= MAX_OFFICIAL_ITEMS &&
             value.all? { |item| item.is_a?(Hash) }
      raise Discourse::InvalidParameters.new(OFFICIAL_ITEMS_FIELD)
    end
    { items: value.map(&:with_indifferent_access), base_digest: digest }
  rescue JSON::ParserError
    raise Discourse::InvalidParameters.new(OFFICIAL_ITEMS_FIELD)
  end

  def self.publish_official_items(topic, user, value)
    PublishOfficialItems.call(
      params: parse_official_items(value, editing: topic.persisted?),
      topic:,
      guardian: user.guardian,
    ) do
      on_success { |before_items:, after_items:| { before_items:, after_items: } }
      on_failed_policy(:current_publication) { raise IsbfCalendar::PublicationConflict }
      on_failure { raise Discourse::InvalidParameters.new(I18n.t("isbf_calendar.invalid_items")) }
    end
  end
end
