# frozen_string_literal: true

module IsbfCalendar
  class PublishOfficialItems
    include Service::Base

    params do
      attribute :items
      attribute :base_digest
      validates :items, length: { maximum: MAX_OFFICIAL_ITEMS }

      validate do
        unless items.is_a?(Array) && items.all? { |item| item.is_a?(Hash) }
          errors.add(:items, :invalid)
        end
      end
    end

    policy :can_publish

    transaction do
      model :existing, optional: true
      policy :current_publication
      step :snapshot_publication
      only_if :publishing do
        try ArgumentError do
          step :prepare_items
          step :link_registration_deadlines
        end
        step :save_items
      end
    end

    private

    def can_publish(topic:, guardian:)
      IsbfCalendar.official_topic?(topic) && guardian.user &&
        (guardian.is_staff? || DiscourseAcademyRoles.official_member?(guardian.user)) &&
        (!topic.persisted? || guardian.can_edit?(topic.first_post))
    end

    def fetch_existing(topic:)
      return [] unless topic.persisted?

      # Lock the parent even when there are no children to lock yet.
      Topic.select(:id).lock.find(topic.id)
      OfficialItem.active.where(topic_id: topic.id).order(:position, :id).to_a
    end

    def current_publication(topic:, params:, existing:)
      return true unless topic.persisted?
      if params.base_digest.nil?
        return(
          params.items.size == existing.size &&
            existing.each_with_index.all? do |item, i|
              item.matches_publication?(params.items[i], existing)
            end
        )
      end
      params.base_digest == OfficialItem.publication_digest(topic.id, existing)
    end

    def snapshot_publication(existing:)
      context[:before_items] = existing.map do |item|
        item.publication_snapshot.as_json.merge("id" => item.id)
      end
      context[:after_items] = context[:before_items]
    end

    def publishing(topic:, params:)
      !topic.persisted? || !params.base_digest.nil?
    end

    def prepare_items(topic:, params:, existing:)
      existing_by_id = existing.index_by(&:id)
      used_ids = Set.new
      context[:items] = params.items.each_with_index.map do |payload, position|
        item =
          if payload[:id].present?
            id = payload[:id]
            raise ArgumentError unless id.is_a?(Integer) && used_ids.add?(id)
            record = existing_by_id.fetch(id) { raise ArgumentError }
            raise ArgumentError if payload[:revision] != record.revision
            record
          else
            topic.isbf_official_calendar_items.build
          end
        item.assign_attributes(OfficialItem.attributes_from_payload(payload).merge(position:))
        item.topic = topic
        item.registration_deadline = nil
        fail! unless item.valid?
        item
      end
      context[:removed_items] = existing.reject { |item| used_ids.include?(item.id) }
    end

    def link_registration_deadlines(params:, items:)
      existing_by_id = items.select(&:persisted?).index_by(&:id)
      used_deadlines = Set.new
      items.each_with_index do |item, position|
        payload = params.items[position].with_indifferent_access
        deadline =
          if payload.key?(:registration_deadline_index)
            raise ArgumentError unless item.schedule_kind == "event"
            index = payload[:registration_deadline_index]
            valid_index = index.nil? || (index.is_a?(Integer) && index >= 0 && index < items.length)
            raise ArgumentError unless valid_index
            items[index] unless index.nil?
          elsif item.schedule_kind == "event" && item.registration_deadline_id_in_database
            existing_by_id[item.registration_deadline_id_in_database]
          end
        if deadline
          unless deadline.schedule_kind == "deadline" && !deadline.cancelled? &&
                   used_deadlines.add?(deadline)
            raise ArgumentError
          end
        end
        item.registration_deadline = deadline
        fail! unless item.valid?
      end
    end

    def save_items(topic:, items:, removed_items:)
      if topic.persisted?
        items.sort_by { |item| item.schedule_kind == "deadline" ? 0 : 1 }.each(&:save!)
        removed_items.each { |item| item.update!(cancelled: true, registration_deadline: nil) }
        topic.association(:isbf_official_calendar_items).reset
      end
      context[:after_items] = items.map do |item|
        item.publication_snapshot.as_json.merge("id" => item.id)
      end
    end
  end
end
