# frozen_string_literal: true

require "faraday/logging/formatter"

class OIDCFaradayFormatter < Faraday::Logging::Formatter
  def request(env)
    warn "OIDC Debugging: request #{env.method.upcase}"
  end

  def response(env)
    warn "OIDC Debugging: response to #{env.method.upcase}, status #{env.status}"
  end
end
