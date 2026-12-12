# frozen_string_literal: true

module IsbfLearning
  class FileMaintenance
    RETENTION = 7.days

    def report
      counts = Hash.new(0)
      references = reference_states
      disk = disk_inventory
      quota = PluginStore.get(STORE, Files::QUOTA_KEY)
      result = {
        quota_bytes: quota || 0,
        metadata_bytes: 0,
        disk_bytes: disk.values.grep(Integer).sum,
        states: counts,
        missing: 0,
        size_mismatches: 0,
        unsafe: disk.values.count(:unsafe),
        needs_timestamp: 0,
        eligible: 0,
        retrying: 0,
      }
      each_record do |id, data|
        state = data ? references[id] || (data["bound"] ? :bound : :unbound) : :invalid
        counts[state] += 1
        size = disk.delete(id)
        next unless data

        result[:metadata_bytes] += data["size"]
        result[:missing] += 1 if size.nil?
        result[:size_mismatches] += 1 if size.is_a?(Integer) && size != data["size"]
        next unless state == :unbound

        result[:retrying] += 1 if data["cleanup_pending"]
        next unless disk_matches?(data, size)

        case action(data)
        when :observe
          result[:needs_timestamp] += 1
        when :remove
          result[:eligible] += 1
        end
      end
      result.merge(untracked: disk.size)
    end

    def cleanup!
      results = Hash.new(0)
      each_record do |id, data|
        next unless data && !data["bound"] && action(data)
        begin
          result = prepare(id)
          result = remove(id) if result == :remove
          results[result || :skipped] += 1
        rescue SystemCallError, StorageError
          results[:failed] += 1
        end
      end
      results
    end

    private

    def each_record
      PluginStoreRow
        .where(plugin_name: STORE)
        .where("key LIKE 'file:%'")
        .find_each do |row|
          id = row.key.delete_prefix("file:")
          yield id, Files.valid_id?(id) ? metadata(row) : nil
        end
    end

    def metadata(row)
      return unless row&.type_name == "JSON"
      data = JSON.parse(row.value)
      return unless data.is_a?(Hash) && data["size"].is_a?(Integer) && data["size"].positive?
      return unless data["owner_id"].is_a?(Integer) && data["name"].is_a?(String)
      if [nil, true, false].exclude?(data["bound"]) ||
           [nil, true, false].exclude?(data["cleanup_pending"])
        return
      end
      %w[uploaded_at orphaned_at].each { |key| Time.iso8601(data.fetch(key)) if data.key?(key) }
      data
    rescue JSON::ParserError, TypeError, ArgumentError
      nil
    end

    def disk_inventory
      directory = Files.directory
      files = {}
      if File.directory?(directory)
        Dir.each_child(directory) { |id| files[id] = disk_size(id) if Files.valid_id?(id) }
      end
      files
    end

    def disk_size(id)
      stat = File.lstat(Files.path(id))
      stat.file? ? stat.size : :unsafe
    rescue Errno::ENOENT
      nil
    rescue StorageError
      :unsafe
    end

    def disk_matches?(data, size)
      size == data["size"] || (size.nil? && data["cleanup_pending"])
    end

    def reference_states
      states = {}
      ReviewableQueuedPost.pending.in_batches do |batch|
        batch
          .pluck(Arel.sql("payload::text"))
          .each { |payload| payload.to_s.scan(/[0-9a-f-]{36}/) { |id| states[id] = :pending } }
      end
      # Keep deleted topics, deleted first posts and dangling references protected.
      TopicCustomField
        .where(name: FILES_FIELD)
        .in_batches do |batch|
          batch
            .joins("LEFT JOIN topics ON topics.id = topic_custom_fields.topic_id")
            .joins("LEFT JOIN posts ON posts.topic_id = topics.id AND posts.post_number = 1")
            .pluck(:value, "topics.deleted_at", "posts.deleted_at")
            .each do |value, topic_deleted, post_deleted|
              state = topic_deleted || post_deleted ? :recoverable : :published
              value
                .to_s
                .scan(/[0-9a-f-]{36}/) { |id| states[id] = state unless states[id] == :published }
            end
        end
      states
    end

    def action(data)
      timestamp = data["uploaded_at"] || data["orphaned_at"]
      return :observe unless timestamp
      :remove if Time.iso8601(timestamp) <= RETENTION.ago
    end

    def with_candidate(id)
      # Submission and review take the catalog lock before validating file IDs.
      # Uploads serialize quota changes on the same counter row.
      Courses.with_catalog_lock do
        store = PluginStoreRow.where(plugin_name: STORE).lock
        counter = store.find_by(key: Files::QUOTA_KEY)
        row = store.find_by(key: "file:#{id}")
        data = metadata(row)
        next unless data && !data["bound"]
        next if TopicCustomField.where(name: FILES_FIELD).where("value LIKE ?", "%#{id}%").exists?
        next if ReviewableQueuedPost.pending.where("payload::text LIKE ?", "%#{id}%").exists?
        unless counter&.type_name == "Integer" && counter.value.to_s.match?(/\A\d+\z/) &&
                 counter.value.to_i >= data["size"]
          next
        end
        next unless File.directory?(Files.directory)

        size = disk_size(id)
        next unless disk_matches?(data, size)

        yield row, data, counter, size
      end
    end

    def prepare(id)
      with_candidate(id) do |row, data|
        case action(data)
        when :observe
          row.update!(value: data.merge(orphaned_at: Time.now.utc.iso8601(6)).to_json)
          :observed
        when :remove
          # Persist intent before unlinking. A retry can finish even if the process
          # dies after unlink and the quota transaction rolls back.
          unless data["cleanup_pending"]
            row.update!(value: data.merge(cleanup_pending: true).to_json)
          end
          :remove
        end
      end
    end

    def remove(id)
      with_candidate(id) do |row, data, counter, size|
        next unless data["cleanup_pending"] && action(data) == :remove

        counter.update!(value: (counter.value.to_i - data["size"]).to_s)
        row.destroy!
        File.unlink(Files.path(id)) if size
        :removed
      end
    end
  end
end
