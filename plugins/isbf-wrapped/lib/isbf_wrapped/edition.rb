# frozen_string_literal: true

module ::IsbfWrapped
  class Edition
    CONFIG_PATH = File.expand_path("../../config/editions.yml", __dir__)
    Tier = Struct.new(:min_members, :hour_bins, :series, :category_limit, keyword_init: true)

    attr_reader :year, :name, :timezone, :zone, :starts_on, :ends_on, :launch_on

    def self.enabled
      return [] unless SiteSetting.isbf_wrapped_enabled

      years = SiteSetting.isbf_wrapped_years.split("|").map(&:strip)
      editions.values.select { |edition| years.include?(edition.year.to_s) }
    end

    def self.find(year)
      enabled.find { |edition| edition.year.to_s == year }
    end

    def self.latest
      enabled.max_by(&:year)
    end

    def self.editions
      @editions ||=
        YAML.safe_load_file(CONFIG_PATH).to_h { |year, config| [year, new(year, config).freeze] }
    end
    private_class_method :editions

    def initialize(year, config)
      @year = year
      @name = config["name"].presence
      @timezone = config.fetch("timezone")
      @zone = Time.find_zone!(@timezone)
      @starts_on = Date.iso8601(config.fetch("starts_on"))
      @ends_on = Date.iso8601(config.fetch("ends_on"))
      @launch_on = Date.iso8601(config.fetch("launch_on"))
      @tiers = config.fetch("tiers").map { |tier| Tier.new(**tier.symbolize_keys).freeze }
    end

    def path
      "/wrapped/#{year}"
    end

    def midnight(date)
      zone.local(date.year, date.month, date.day)
    end

    def starts_at
      midnight(starts_on)
    end

    def ends_at
      midnight(ends_on)
    end

    def tier_for(members)
      @tiers.select { |tier| tier.min_members <= members }.max_by(&:min_members)
    end

    def header(as_of, kind)
      {
        schema: "isbf-wrapped.#{kind}",
        version: VERSION,
        year:,
        environment: Rails.env.to_s,
        as_of: as_of.utc.iso8601,
        window: {
          timezone:,
          starts_on: starts_on.iso8601,
          ends_on: ends_on.iso8601,
          launch_on: launch_on.iso8601,
        },
      }
    end
  end
end
