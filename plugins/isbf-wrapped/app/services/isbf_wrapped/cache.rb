# frozen_string_literal: true

module ::IsbfWrapped
  module Cache
    # Bumped whenever a payload gains fields, so a cached payload from before a release is
    # never served after it. The contract version stays 1: every addition is optional.
    REVISION = 2

    def self.community(report)
      key =
        "isbf_wrapped:community:v#{VERSION}r#{REVISION}:#{report.edition.year}:k#{report.minimum}:t#{report.tier.min_members}"
      data = fetch(key, report) { community_lifetime(report) }
      report.with_calendar_snapshot(data)
    end

    def self.personal(report)
      key = "isbf_wrapped:me:v#{VERSION}r#{REVISION}:#{report.edition.year}:#{report.user.id}"
      fetch(key, report) { window_lifetime(report, personal_lifetime) }
    end

    def self.record_reveal(report)
      key = "isbf_wrapped:revealed:v#{VERSION}:#{report.edition.year}"
      Discourse.redis.multi do |redis|
        redis.sadd(key, report.user.id)
        redis.expire(key, personal_lifetime.to_i)
      end
    rescue Redis::BaseError => e
      Rails.logger.warn("Wrapped #{report.edition.year} reveal marker unavailable (#{e.class})")
    end

    def self.fetch(key, report)
      cache = Discourse.cache
      cache.read(key) ||
        DistributedMutex.synchronize("#{key}:lock") do
          cache.read(key) ||
            report.payload.tap do |data|
              ttl = yield
              cache.write(key, data, expires_in: ttl) if report.complete? && ttl.positive?
            end
        end
    end

    def self.community_lifetime(report)
      lifetime =
        if Rails.env.development?
          60
        elsif report.now >= report.edition.ends_at
          30.days
        else
          SiteSetting.isbf_wrapped_community_cache_minutes.minutes
        end
      window_lifetime(report, lifetime)
    end

    def self.window_lifetime(report, lifetime)
      return lifetime.to_i if report.now >= report.edition.ends_at

      next_day = report.now.in_time_zone(report.edition.zone).to_date + 1
      boundary = [report.edition.midnight(next_day), report.edition.ends_at].min
      [lifetime.to_i, (boundary - Time.current).floor].min
    end

    def self.personal_lifetime
      SiteSetting.isbf_wrapped_personal_cache_minutes.minutes
    end

    private_class_method :fetch, :community_lifetime, :window_lifetime, :personal_lifetime
  end
end
