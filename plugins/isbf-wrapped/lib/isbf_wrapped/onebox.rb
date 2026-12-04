# frozen_string_literal: true

module ::IsbfWrapped
  # Turns a pasted /wrapped or /wrapped/:year link into a card (block) or a titled link (inline).
  # The card is built from the edition config alone: it carries no community or personal data,
  # so it can appear in any post, digest or email. Disabled or unknown years stay plain links.
  module Onebox
    ACTIONS = %w[show latest].freeze

    def self.edition_for(route)
      return if route[:controller] != "isbf_wrapped/pages" || ACTIONS.exclude?(route[:action])

      route[:year].present? ? Edition.find(route[:year].to_s) : Edition.latest
    end

    def self.title(edition)
      I18n.t(
        "isbf_wrapped.onebox.title",
        name: edition.name || I18n.t("isbf_wrapped.onebox.default_name"),
        year: edition.year,
      )
    end

    # Cooked posts are shared by every reader, so the card speaks the site's default language.
    def self.card(url, route)
      edition = edition_for(route)
      return unless edition

      I18n.with_locale(SiteSetting.default_locale) { card_html(edition) }
    end

    def self.card_html(edition)
      href = ERB::Util.html_escape("#{Discourse.base_url}#{edition.path}")
      name = ERB::Util.html_escape(edition.name || I18n.t("isbf_wrapped.onebox.default_name"))
      meta = ERB::Util.html_escape(I18n.t("isbf_wrapped.onebox.meta", year: edition.year))
      open = ERB::Util.html_escape(I18n.t("isbf_wrapped.onebox.open"))

      <<~HTML.squish
        <aside class="onebox isbf-wrapped-onebox">
          <a class="isbf-wrapped-onebox__link" href="#{href}">
            <span class="isbf-wrapped-onebox__mark" aria-hidden="true"><i></i><i></i></span>
            <span class="isbf-wrapped-onebox__text">
              <strong class="isbf-wrapped-onebox__name">#{name}</strong>
              <span class="isbf-wrapped-onebox__meta">#{meta}</span>
            </span>
            <span class="isbf-wrapped-onebox__open">#{open}</span>
          </a>
        </aside>
      HTML
    end

    def self.inline(url, route)
      edition = edition_for(route)
      return unless edition

      title = I18n.with_locale(SiteSetting.default_locale) { title(edition) }
      { url: "#{Discourse.base_url}#{edition.path}", title: }
    end
  end
end
